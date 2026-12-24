package lab

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/users"
	"app/features/visits"
)

type fulfillmentAction struct {
	Action       string `json:"action"`
	Label        string `json:"label"`
	RequiresNote bool   `json:"requiresNote"`
	next         string
}

var fulfillmentActions = map[string][]fulfillmentAction{
	"queued":   {{"send", "Record sent to lab", false, "sent"}},
	"sent":     {{"receive", "Record received from lab", false, "received"}},
	"received": {{"pass_qc", "Pass quality check", false, "ready"}, {"fail_qc", "Record failed quality check", true, "remake"}},
	"remake":   {{"send_remake", "Record remake sent", false, "sent"}},
	"ready":    {{"notify", "Record patient notified", false, "notified"}, {"dispatch", "Record delivery dispatched", false, "in_transit"}},
	"notified": {{"dispatch", "Record delivery dispatched", false, "in_transit"}},
}

var cancelFulfillment = fulfillmentAction{"cancel_lab", "Confirm lab cancellation and frame return", true, "cancelled"}

func availableActions(status string, admin bool) []fulfillmentAction {
	actions := fulfillmentActions[status]
	if admin && status != "cancelled" {
		return append(append([]fulfillmentAction{}, actions...), cancelFulfillment)
	}
	return actions
}

type fulfillmentEvent struct {
	ID         uuid.UUID `json:"id"`
	Action     string    `json:"action"`
	Note       string    `json:"note"`
	Recorder   string    `json:"recorder"`
	RecordedAt time.Time `json:"recordedAt"`
}

type fulfillmentOrder struct {
	ID                  uuid.UUID
	DispensingID        uuid.UUID `db:"dispensing_order_id"`
	HandedOverAt        *time.Time
	HandoverMethod      *string
	FulfillmentStatus   string
	FulfillmentRevision int
}

func readFulfillmentOrder(ctx context.Context, visitID, labOrderID uuid.UUID) (fulfillmentOrder, error) {
	query := workspaceOrder(visitID)
	if labOrderID == uuid.Nil() {
		query = query.WhereNull("dispensing_orders.replaces_id")
	} else {
		query = query.WhereEq("lab_orders.id", labOrderID)
	}
	return query.Select("lab_orders.id", "lab_orders.dispensing_order_id", "lab_orders.handed_over_at",
		"lab_orders.handover_method", "lab_orders.fulfillment_status", "lab_orders.fulfillment_revision").First[fulfillmentOrder](ctx)
}

type fulfillmentInput struct {
	Action   string    `json:"action"`
	Revision *int      `json:"revision"`
	Note     string    `json:"note"`
	OrderID  uuid.UUID `json:"orderId"`
}

func (input *fulfillmentInput) Rules() validation.Rules {
	return validation.For(input,
		rule.Field(&input.Action, rule.Required, rule.In("send", "receive", "pass_qc", "fail_qc", "send_remake", "notify", "dispatch", "cancel_lab")),
		rule.Field(&input.Revision, rule.Required, rule.Min(0)),
		rule.Field(&input.Note, rule.Max(500)),
	)
}

var errFulfillment = errors.New("This lab action is no longer available. Refresh the order before trying again.")
var errFulfillmentNote = errors.New("Record the reason for this lab action.")

func storeFulfillment(request *web.Request) *web.Response {
	visit, err := model.FromRoute[visits.Visit](request)
	if err != nil {
		return web.Fail(err)
	}
	input, err := request.Validate[fulfillmentInput]()
	if err != nil {
		return web.Fail(err)
	}
	admin, err := auth.Can(request, users.AdminAccess)
	if err != nil {
		return web.Fail(err)
	}
	if input.Action == cancelFulfillment.Action && !admin {
		return web.Abort(403)
	}
	err = db.Transaction(request, func(ctx context.Context) error {
		saved, err := readFulfillmentOrder(ctx, visit.ID, input.OrderID)
		if errors.Is(err, sql.ErrNoRows) {
			return errFulfillment
		}
		if err != nil {
			return err
		}
		if saved.HandedOverAt != nil || saved.FulfillmentRevision != *input.Revision {
			return errFulfillment
		}
		for _, action := range availableActions(saved.FulfillmentStatus, admin) {
			if action.Action != input.Action {
				continue
			}
			note := strings.TrimSpace(input.Note)
			if action.RequiresNote && note == "" {
				return errFulfillmentNote
			}
			count, err := db.Table("lab_orders").WhereEq("id", saved.ID).WhereEq("fulfillment_revision", saved.FulfillmentRevision).
				WhereNull("handed_over_at").Update(ctx, db.Values{"fulfillment_status": action.next, "fulfillment_revision": saved.FulfillmentRevision + 1})
			if err != nil {
				return err
			}
			if count != 1 {
				return errFulfillment
			}
			return db.Table("lab_order_events").Insert(ctx, db.Values{
				"id": uuid.NewV7(), "lab_order_id": saved.ID, "recorded_by": users.CurrentUser(request).ID,
				"action": action.Action, "note": note, "recorded_at": time.Now().UTC(),
			})
		}
		return errFulfillment
	})
	if errors.Is(err, errFulfillmentNote) {
		return web.Invalid("note", err.Error())
	}
	if errors.Is(err, errFulfillment) {
		return web.Invalid("action", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", "Lab progress recorded.")
	return web.RedirectRoute("visits.lab.show", visit.ID)
}

func canHandOver(status string) bool {
	return status == "ready" || status == "notified" || status == "in_transit"
}
