package lab

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/users"
	"app/features/visits"
)

type handoverInput struct {
	Method  string `json:"method"`
	OrderID int64  `json:"orderId"`
}

func (input *handoverInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Method, rule.Required, rule.In("collected", "delivered")))
}

var errHandover = errors.New("Handover requires a passed quality check, completed consultation, and a settled invoice. Dispatched orders must be handed over as delivered.")

func storeHandover(request *web.Request) *web.Response {
	visit, err := model.FromRoute[visits.Visit](request)
	if err != nil {
		return web.Fail(err)
	}
	input, err := request.Validate[handoverInput]()
	if err != nil {
		return web.Fail(err)
	}
	err = db.Transaction(request, func(ctx context.Context) error {
		saved, err := readFulfillmentOrder(ctx, visit.ID, input.OrderID)
		if errors.Is(err, sql.ErrNoRows) {
			return errHandover
		}
		if err != nil {
			return err
		}
		if saved.HandedOverAt != nil {
			if saved.HandoverMethod != nil && *saved.HandoverMethod == input.Method {
				return nil
			}
			return errHandover
		}
		if visit.Stage != visits.ConsultationCompleted || !canHandOver(saved.FulfillmentStatus) ||
			(saved.FulfillmentStatus == "in_transit") != (input.Method == "delivered") {
			return errHandover
		}
		item, err := eligible(visit.ID).WhereEq("dispensing_orders.id", saved.DispensingID).Select("dispensing_orders.frame_id").First[struct{ FrameID int64 }](ctx)
		if errors.Is(err, sql.ErrNoRows) {
			return errHandover
		}
		if err != nil {
			return err
		}
		count, err := db.Table("lab_orders").WhereEq("id", saved.ID).WhereNull("handed_over_at").Update(ctx, db.Values{
			"handed_over_at": time.Now().UTC(), "handed_over_by": users.CurrentUser(request).ID, "handover_method": input.Method,
		})
		if err != nil {
			return err
		}
		if count != 1 {
			return errHandover
		}
		count, err = db.Table("dispensing_frames").WhereEq("id", item.FrameID).Where("reserved", ">", 0).Where("on_hand", ">", 0).
			Update(ctx, db.Values{"reserved": db.Raw("reserved - 1"), "on_hand": db.Raw("on_hand - 1")})
		if err != nil {
			return err
		}
		if count != 1 {
			return errors.New("lab order has no stock reservation to consume")
		}
		return nil
	})
	if errors.Is(err, errHandover) {
		return web.Invalid("method", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", "Patient handover recorded.")
	return web.RedirectRoute("visits.lab.show", visit.ID)
}
