package lab

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"uuid"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/features/users"
	"app/features/visits"
)

func Register(router *routing.Router) {
	staff := users.StaffRoutes(router)
	staff.Get("/lab", index).Name("lab.index")
	staff.Post("/lab/query", queryQueue).Name("lab.query")
	staff.Get("/visits/{visit}/lab", show).Name("visits.lab.show")
	staff.Get("/visits/{visit}/lab/print", printOrder).Name("visits.lab.print")
	staff.Post("/visits/{visit}/lab", store).Middleware(users.Require(submitLabOrder)).Name("visits.lab.store")
	staff.Post("/visits/{visit}/lab/handover", storeHandover).Middleware(users.Require(submitLabOrder)).Name("visits.lab.handover.store")
	staff.Post("/visits/{visit}/lab/fulfillment", storeFulfillment).Middleware(users.Require(submitLabOrder)).Name("visits.lab.fulfillment.store")
}

func submitLabOrder(ctx context.Context, user *users.User) error { return users.StaffAccess(ctx, user) }

func show(request *web.Request) *web.Response {
	visit, err := model.FromRoute[visits.Visit](request)
	if err != nil {
		return web.Fail(err)
	}
	authorized, err := auth.Can(request, submitLabOrder)
	if err != nil {
		return web.Fail(err)
	}
	canConsult, err := auth.Can(request, users.ViewClinicalVisit)
	if err != nil {
		return web.Fail(err)
	}
	admin, err := auth.Can(request, users.AdminAccess)
	if err != nil {
		return web.Fail(err)
	}
	props := inertia.Props{"visitId": visit.ID, "visitNumber": visit.Number, "order": nil, "eyes": []optics{}, "candidate": nil, "canSubmit": false, "canHandover": false, "canConsult": canConsult, "fitting": nil}
	var requestedID uuid.UUID
	if value := request.URL.Query().Get("order"); value != "" {
		requestedID, err = uuid.Parse(value)
		if err != nil || requestedID == uuid.Nil() {
			return web.Abort(404)
		}
	}
	err = db.Transaction(request, func(ctx context.Context) error {
		progress, err := visits.ReadProgress(ctx, visit.ID)
		if err != nil {
			return err
		}
		props["progress"] = progress
		lookup := workspaceOrder(visit.ID)
		if requestedID != uuid.Nil() {
			lookup = ordersForVisit(visit.ID).WhereEq("lab_orders.id", requestedID)
		}
		saved, err := lookup.Join("users", "users.id", "=", "lab_orders.submitted_by").
			Select("lab_orders.*").SelectRaw("users.name AS submitter").
			SelectRaw("(SELECT number FROM dispensing_orders WHERE dispensing_orders.id = lab_orders.dispensing_order_id) AS dispensing_number").
			SelectRaw("(SELECT number FROM prescriptions WHERE prescriptions.id = lab_orders.prescription_id) AS prescription_number").First[order](ctx)
		if err == nil {
			current, err := workspaceOrder(visit.ID).WhereEq("lab_orders.id", saved.ID).Exists(ctx)
			if err != nil {
				return err
			}
			props["historicalOrder"] = !current
			props["order"] = saved
			props["fitting"] = json.RawMessage(saved.Fitting)
			events, err := db.Table("lab_order_events").Join("users", "users.id", "=", "lab_order_events.recorded_by").
				WhereEq("lab_order_id", saved.ID).Select("lab_order_events.*").SelectRaw("users.name AS recorder").
				OrderByDesc("lab_order_events.id").Get[fulfillmentEvent](ctx)
			if err != nil {
				return err
			}
			props["fulfillmentEvents"] = events
			if current && authorized && saved.HandedOverAt == nil {
				props["fulfillmentActions"] = availableActions(saved.FulfillmentStatus, admin)
			}
			if current && authorized && saved.HandedOverAt == nil && canHandOver(saved.FulfillmentStatus) && visit.Stage == visits.ConsultationCompleted {
				ready, err := eligible(visit.ID).Exists(ctx)
				if err != nil {
					return err
				}
				props["canHandover"] = ready
			}
			eyes, err := db.Table("lab_order_eyes").WhereEq("lab_order_id", saved.ID).Get[optics](ctx)
			props["eyes"] = eyes
			return err
		}
		if requestedID != uuid.Nil() || !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		draft, err := candidateForVisit(visit.ID).Select("dispensing_orders.id", "dispensing_orders.frame_label", "dispensing_orders.lens_label", "dispensing_orders.confirmed_at", "dispensing_orders.currency", "dispensing_orders.prescription_id", "dispensing_orders.fitting").
			SelectRaw("visit_invoices.total_minor - visit_invoices.paid_minor AS balance").
			SelectRaw("(SELECT number FROM prescriptions WHERE prescriptions.id = dispensing_orders.prescription_id) AS prescription_number").First[candidate](ctx)
		if errors.Is(err, sql.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		props["candidate"] = draft
		props["fitting"] = json.RawMessage(draft.Fitting)
		if !authorized {
			return nil
		}
		ready, err := eligible(visit.ID).Exists(ctx)
		if err != nil || !ready {
			return err
		}
		props["canSubmit"] = true
		props["eyes"], err = db.Table("prescription_eyes").WhereEq("prescription_id", draft.PrescriptionID).Get[optics](ctx)
		return err
	})
	if requestedID != uuid.Nil() && errors.Is(err, sql.ErrNoRows) {
		return web.Abort(404)
	}
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/lab/page", props)
}

func store(request *web.Request) *web.Response {
	visit, err := model.FromRoute[visits.Visit](request)
	if err != nil {
		return web.Fail(err)
	}
	input, err := request.Validate[struct {
		DispensingID uuid.UUID `json:"dispensingId"`
	}]()
	if err != nil {
		return web.Fail(err)
	}
	created, err := submit(request, visit.ID, users.CurrentUser(request).ID, input.DispensingID)
	if errors.Is(err, errNotReady) || errors.Is(err, errCancelled) {
		return web.Invalid("submission", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	if created {
		inertia.Flash(request, "notice", "Order added to the local lab queue.")
	} else {
		inertia.Flash(request, "notice", "This order is already in the lab queue.")
	}
	return web.RedirectRoute("visits.lab.show", visit.ID)
}
