package dispensing

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/billing"
	"app/features/users"
)

type cancellationInput struct {
	Version int64  `json:"version"`
	Reason  string `json:"reason"`
	OrderID int64  `json:"orderId"`
}

func (input *cancellationInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Version, rule.Required, rule.Min(1)),
		rule.Field(&input.Reason, rule.Required, rule.Max(500)))
}

var errCannotCancel = errors.New("The order changed, is already cancelled, or has an active lab order.")

func cancelOrder(request *web.Request) *web.Response {
	visit, failure := visitFromRoute(request)
	if failure != nil {
		return failure
	}
	input, err := request.Validate[cancellationInput]()
	if err != nil {
		return web.Fail(err)
	}
	input.Reason = strings.TrimSpace(input.Reason)
	if input.Reason == "" {
		return web.Invalid("reason", "Enter the reason for cancellation.")
	}
	actor := users.CurrentUser(request).ID
	err = db.TransactionWithAttempts(request, 3, func(ctx context.Context) error {
		saved, err := orderForWrite(visit.ID, input.OrderID).First[order](ctx)
		if errors.Is(err, sql.ErrNoRows) {
			return errCannotCancel
		}
		if err != nil {
			return err
		}
		count, err := db.Table("dispensing_orders").WhereEq("id", saved.ID).WhereEq("version", input.Version).WhereNotNull("confirmed_at").WhereNull("cancelled_at").
			WhereNotExists(db.Table("lab_orders").WhereColumn("dispensing_order_id", "=", "dispensing_orders.id").Where("fulfillment_status", "<>", "cancelled")).
			Update(ctx, db.Values{"cancelled_at": time.Now().UTC(), "version": input.Version + 1})
		if err != nil {
			return err
		}
		if count != 1 {
			return errCannotCancel
		}
		if err := billing.ReverseDispensingCharge(ctx, saved.InvoiceID, saved.ID, actor, input.Reason); err != nil {
			return err
		}
		count, err = db.Table("dispensing_frames").WhereEq("id", saved.FrameID).Where("reserved", ">", 0).
			Update(ctx, db.Values{"reserved": db.Raw("reserved - 1")})
		if err == nil && count != 1 {
			return errors.New("cancelled order has no available stock reservation to release")
		}
		return err
	})
	if errors.Is(err, errCannotCancel) || errors.Is(err, billing.ErrDispensingCredit) {
		return web.Invalid("cancellation", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", "Order cancelled. Frame released and the dispensing charge credited.")
	return web.RedirectRoute("visits.dispensing.show", visit.ID)
}
