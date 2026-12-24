package dispensing

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"maps"
	"net/url"
	"time"
	"uuid"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/routing"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/billing"
	"app/features/clinic"
	"app/features/inventory"
	"app/features/optometry"
	"app/features/patients"
	"app/features/prescriptions"
	"app/features/users"
	"app/features/visits"
)

func Register(router *routing.Router) {
	staff := users.StaffRoutes(router)
	staff.Get("/visits/{visit}/dispensing-billing", showWorkspace).Name("visits.dispensing-billing.show")
	staff.Get("/visits/{visit}/dispensing", redirectWorkspace(false)).Name("visits.dispensing.show")
	staff.Get("/visits/{visit}/invoice", redirectWorkspace(true)).Name("visits.invoice.show")
	staff.Post("/visits/{visit}/dispensing", store).Middleware(users.Require(editQuote)).Name("visits.dispensing.store")
	staff.Post("/visits/{visit}/dispensing/confirm", confirm).Middleware(users.Require(confirmDispensing)).Name("visits.dispensing.confirm")
	staff.Post("/visits/{visit}/dispensing/cancellation", cancelOrder).Middleware(users.Require(confirmDispensing)).Name("visits.dispensing.cancellation.store")
	administration := staff.Middleware(users.Require(users.AdminAccess))
	administration.Get("/administration/catalog", indexCatalog).Name("administration.catalog.index")
	administration.Post("/administration/catalog", storeCatalogItem).Name("administration.catalog.store")
	registerPricing(administration)
}

func editQuote(ctx context.Context, user *users.User) error { return users.StaffAccess(ctx, user) }

func confirmDispensing(ctx context.Context, user *users.User) error {
	return users.StaffAccess(ctx, user)
}

type order struct {
	ID             uuid.UUID  `json:"id"`
	Number         int64      `json:"number"`
	InvoiceID      uuid.UUID  `json:"-" db:"invoice_id"`
	PrescriptionID uuid.UUID  `json:"prescriptionId" db:"prescription_id"`
	FrameID        uuid.UUID  `json:"frameId" db:"frame_id"`
	LensID         uuid.UUID  `json:"lensId" db:"lens_id"`
	Currency       string     `json:"currency"`
	FrameLabel     string     `json:"frameLabel" db:"frame_label"`
	LensLabel      string     `json:"lensLabel" db:"lens_label"`
	FramePrice     int64      `json:"frameMinor" db:"frame_minor"`
	LensPrice      int64      `json:"lensMinor" db:"lens_minor"`
	LensTintMinor  int64      `json:"lensTintMinor"`
	Version        int64      `json:"version"`
	ConfirmedAt    *time.Time `json:"confirmedAt" db:"confirmed_at"`
	CancelledAt    *time.Time `json:"cancelledAt" db:"cancelled_at"`
	ReplacesID     *uuid.UUID `json:"replacesId"`
	Fitting        string     `json:"-"`
}

type draftInput struct {
	Version    int64          `json:"version"`
	FrameID    uuid.UUID      `json:"frameId"`
	LensID     uuid.UUID      `json:"lensId"`
	Fitting    fittingDetails `json:"fitting"`
	OrderID    uuid.UUID      `json:"orderId"`
	InvoiceID  uuid.UUID      `json:"invoiceId"`
	ReplacesID uuid.UUID      `json:"replacesId"`
}

func (input *draftInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Version, rule.Required, rule.Min(0)),
		rule.Field(&input.FrameID, rule.Required), rule.Field(&input.LensID, rule.Required))
}

type confirmation struct {
	Version int64     `json:"version"`
	OrderID uuid.UUID `json:"orderId"`
}

func (input *confirmation) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Version, rule.Required, rule.Min(1)))
}

func redirectWorkspace(openInvoice bool) func(*web.Request) *web.Response {
	return func(request *web.Request) *web.Response {
		visit, failure := visitFromRoute(request)
		if failure != nil {
			return failure
		}
		redirect := web.RedirectRoute("visits.dispensing-billing.show", visit.ID)
		if openInvoice {
			return redirect.WithQuery(url.Values{"section": {"invoice"}})
		}
		return redirect
	}
}

func showWorkspace(request *web.Request) *web.Response {
	visit, failure := visitFromRoute(request)
	if failure != nil {
		return failure
	}
	patient, err := model.Find[patients.Patient](request, *visit.PatientID)
	if err != nil {
		return web.Fail(err)
	}
	canConsult, err := auth.Can(request, users.ViewClinicalVisit)
	if err != nil {
		return web.Fail(err)
	}
	props := inertia.Props{
		"visitId": visit.ID, "visitNumber": visit.Number, "patientId": patient.ID, "patientNumber": patient.Number, "patientName": patient.FirstName + " " + patient.LastName,
		"canConsult":            canConsult,
		"prescriptionAvailable": false,
		"openInvoice":           request.URL.Query().Get("section") == "invoice",
		"account":               nil, "prescription": nil, "order": nil, "frames": []frame{}, "lenses": []lensPackage{}, "fitting": nil,
	}
	var historyID uuid.UUID
	if value := request.URL.Query().Get("invoice"); value != "" {
		historyID, err = uuid.Parse(value)
		if err != nil || historyID == uuid.Nil() {
			return web.Abort(404)
		}
	}
	err = db.Transaction(request, func(ctx context.Context) error {
		progress, err := visits.ReadProgress(ctx, visit.ID)
		if err != nil {
			return err
		}
		props["progress"] = progress
		invoice, err := billing.InvoiceProps(ctx, visit.ID, historyID)
		if err != nil {
			return err
		}
		maps.Copy(props, invoice)
		if canConsult {
			available, err := optometry.HasFinalizedExam(ctx, visit.ID)
			if err != nil {
				return err
			}
			props["prescriptionAvailable"] = available
		}
		issued, account, err := prerequisites(ctx, visit.ID)
		if err != nil {
			return err
		}
		props["account"], props["prescription"] = account, issued
		history, err := ordersForVisit(visit.ID).WhereNotNull("cancelled_at").Get[order](ctx)
		if err != nil {
			return err
		}
		props["orderHistory"] = history
		if issued == nil || account == nil {
			return nil
		}
		saved, err := ordersForVisit(visit.ID).WhereNull("cancelled_at").First[order](ctx)
		if err == nil {
			props["order"] = saved
			props["fitting"] = json.RawMessage(saved.Fitting)
			labSubmitted, err := db.Table("lab_orders").WhereEq("dispensing_order_id", saved.ID).
				Where("fulfillment_status", "<>", "cancelled").Exists(ctx)
			if err != nil {
				return err
			}
			props["orderLabSubmitted"] = labSubmitted
			if saved.ConfirmedAt != nil {
				orderOptics, err := prescriptions.IssuedOpticsByID(ctx, saved.PrescriptionID)
				if err != nil {
					return err
				}
				props["prescription"] = orderOptics
				return nil
			}
		} else if !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		frames, err := db.Table("dispensing_frames").WhereEq("currency", account.Currency).
			Select("id", "code", "name", "price_minor").SelectRaw("on_hand - reserved AS available").
			OrderBy("name").OrderBy("id").Get[frame](ctx)
		if err != nil {
			return err
		}
		lenses, err := quoteOptions(ctx, account.Currency, issued)
		props["frames"], props["lenses"] = frames, lenses
		return err
	})
	if errors.Is(err, sql.ErrNoRows) && historyID != uuid.Nil() {
		return web.Abort(404)
	}
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/dispensing/page", props)
}

func ordersForVisit(visitID uuid.UUID) *db.Query {
	return db.Table("dispensing_orders").WhereEq("visit_id", visitID).OrderByDesc("id")
}

func orderForWrite(visitID, expectedID uuid.UUID) *db.Query {
	query := db.Table("dispensing_orders").WhereEq("visit_id", visitID).WhereNull("cancelled_at")
	if expectedID == uuid.Nil() {
		return query.WhereNull("replaces_id")
	}
	return query.WhereEq("id", expectedID)
}

func store(request *web.Request) *web.Response {
	visit, failure := visitFromRoute(request)
	if failure != nil {
		return failure
	}
	input, err := request.Validate[draftInput]()
	if err != nil {
		return web.Fail(err)
	}
	if invalid := input.Fitting.check(); len(invalid) > 0 {
		return web.InvalidErrors(invalid)
	}
	fitting, err := json.Marshal(input.Fitting)
	if err != nil {
		return web.Fail(err)
	}
	issued, account, err := prerequisites(request, visit.ID)
	if err != nil {
		return web.Fail(err)
	}
	if issued == nil || account == nil || account.VoidedAt != nil {
		return web.Invalid("version", "An issued prescription and consultation invoice are required.")
	}
	selectedFrame, err := db.Table("dispensing_frames").WhereEq("id", input.FrameID).WhereEq("currency", account.Currency).
		WhereRaw("on_hand > reserved").First[catalogItem](request)
	if errors.Is(err, sql.ErrNoRows) {
		return web.Invalid("frameId", "Choose an in-stock frame priced in the invoice currency.")
	}
	if err != nil {
		return web.Fail(err)
	}
	values := db.Values{
		"frame_id": selectedFrame.ID, "lens_id": input.LensID, "version": input.Version + 1,
		"frame_label": selectedFrame.label(), "frame_minor": selectedFrame.Price,
		"recorded_by":     users.CurrentUser(request).ID,
		"prescription_id": issued.ID, "fitting": string(fitting),
	}
	var count int64
	err = db.Transaction(request, func(ctx context.Context) error {
		current, err := billing.AccountForVisit(ctx, visit.ID)
		if err != nil {
			return err
		}
		if current.ID != account.ID || current.VoidedAt != nil || (input.InvoiceID != uuid.Nil() && current.ID != input.InvoiceID) {
			return errChanged
		}
		currentOptics, err := prescriptions.IssuedOpticsForVisit(ctx, visit.ID)
		if err != nil {
			return err
		}
		if currentOptics.ID != issued.ID {
			return errChanged
		}
		lens, err := db.Table("dispensing_lens_packages").WhereEq("id", input.LensID).WhereEq("currency", current.Currency).First[lensPackage](ctx)
		if errors.Is(err, sql.ErrNoRows) {
			return errLensCoverage
		}
		if err != nil {
			return err
		}
		bands, err := lensBands().WhereEq("lens_id", lens.ID).Get[lensBand](ctx)
		if err != nil {
			return err
		}
		sphere, cylinder := maxOpticalPowers(&currentOptics)
		price, eligible := bandPrice(lens.Price, sphere, cylinder, bands)
		if !eligible {
			return errLensCoverage
		}
		var tint int64
		if input.Fitting.Tint != "" {
			tint = lens.TintMinor
		}
		values["lens_label"], values["lens_minor"], values["lens_tint_minor"] = lens.label(), price+tint, tint
		if input.Version != 0 {
			count, err = orderForWrite(visit.ID, input.OrderID).WhereEq("invoice_id", current.ID).
				WhereEq("version", input.Version).WhereNull("confirmed_at").Update(ctx, values)
			return err
		}
		latest, err := ordersForVisit(visit.ID).First[order](ctx)
		switch {
		case err == nil && latest.CancelledAt != nil && latest.ID == input.ReplacesID && input.InvoiceID == current.ID:
			values["replaces_id"] = latest.ID
		case errors.Is(err, sql.ErrNoRows) && input.ReplacesID == uuid.Nil():
		case err != nil && !errors.Is(err, sql.ErrNoRows):
			return err
		default:
			return errChanged
		}
		if input.InvoiceID == uuid.Nil() && current.ReplacesID != nil {
			return errChanged
		}
		values["id"], values["number"] = uuid.NewV7(), clinic.NextNumber("dispensing_orders")
		values["visit_id"], values["invoice_id"], values["currency"] = visit.ID, current.ID, current.Currency
		count, err = db.Table("dispensing_orders").InsertOrIgnore(ctx, values)
		return err
	})
	if errors.Is(err, errChanged) {
		return web.Invalid("version", err.Error())
	}
	if errors.Is(err, errLensCoverage) {
		return web.Invalid("lensId", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	if count != 1 {
		return web.Invalid("version", "The order changed or was confirmed. Reload before editing.")
	}
	inertia.Flash(request, "notice", "Dispensing draft saved. No stock or money has changed.")
	return web.RedirectRoute("visits.dispensing.show", visit.ID)
}

var (
	errChanged      = errors.New("The order, prescription, or invoice changed. Review and save the quote before confirming.")
	errStock        = errors.New("This frame is no longer available. Choose a different frame and save a new quote.")
	errLensCoverage = errors.New("Choose a lens package in the invoice currency that covers the issued prescription.")
)

func confirm(request *web.Request) *web.Response {
	visit, failure := visitFromRoute(request)
	if failure != nil {
		return failure
	}
	input, err := request.Validate[confirmation]()
	if err != nil {
		return web.Fail(err)
	}
	actorID := users.CurrentUser(request).ID
	var replayed bool
	err = db.Transaction(request, func(ctx context.Context) error {
		query := orderForWrite(visit.ID, input.OrderID).
			WhereExists(db.Table("visit_invoices").WhereColumn("visit_invoices.id", "=", "dispensing_orders.invoice_id").WhereNull("voided_at"))
		count, err := query.WhereEq("version", input.Version).WhereNull("confirmed_at").
			WhereNotExists(db.Table("prescriptions").WhereColumn("supersedes_id", "=", "dispensing_orders.prescription_id")).Update(ctx, db.Values{
			"confirmed_at": time.Now().UTC(), "confirmed_by": actorID, "version": input.Version + 1,
		})
		if err != nil {
			return err
		}
		if count == 0 {
			replayed, err = query.WhereEq("version", input.Version+1).WhereNotNull("confirmed_at").Exists(ctx)
			if err == nil && !replayed {
				return errChanged
			}
			return err
		}
		saved, err := query.First[order](ctx)
		if err != nil {
			return err
		}
		if err := inventory.Reserve(ctx, saved.FrameID, actorID, saved.ID); errors.Is(err, inventory.ErrBalance) {
			return errStock
		} else if err != nil {
			return err
		}
		return billing.AddDispensingCharge(ctx, saved.InvoiceID, saved.ID, saved.FramePrice+saved.LensPrice, saved.Currency)
	})
	if errors.Is(err, errChanged) || errors.Is(err, errStock) {
		return web.Invalid("confirm", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	if replayed {
		inertia.Flash(request, "notice", "This dispensing order was already confirmed.")
	} else {
		inertia.Flash(request, "notice", "Order confirmed. Frame reserved and dispensing added to the invoice.")
	}
	return web.RedirectRoute("visits.dispensing.show", visit.ID)
}

func visitFromRoute(request *web.Request) (visits.Visit, *web.Response) {
	visit, err := model.FromRoute[visits.Visit](request)
	if err != nil {
		return visit, web.Fail(err)
	}
	if visit.PatientID == nil || (visit.Stage != visits.Consulting && visit.Stage != visits.ConsultationCompleted) {
		return visit, web.Abort(409)
	}
	return visit, nil
}

func prerequisites(ctx context.Context, visitID uuid.UUID) (*prescriptions.IssuedOptics, *billing.VisitAccount, error) {
	var issued *prescriptions.IssuedOptics
	record, err := prescriptions.IssuedOpticsForVisit(ctx, visitID)
	if err == nil {
		issued = &record
	} else if !errors.Is(err, sql.ErrNoRows) {
		return nil, nil, err
	}
	account, err := billing.AccountForVisit(ctx, visitID)
	if errors.Is(err, sql.ErrNoRows) {
		return issued, nil, nil
	}
	if err != nil {
		return nil, nil, err
	}
	return issued, &account, nil
}
