package inventory

import (
	"context"
	"errors"
	"time"
	"uuid"

	"go.laravel.com/db"
)

var ErrBalance = errors.New("Stock changed or the new balance would leave reservations uncovered. Review the current balance and try again.")

const LowStock = "on_hand - reserved <= low_stock_threshold"

type movement struct {
	kind, reason     string
	onHand, reserved int64
	actorID, orderID *uuid.UUID
}

func Reserve(ctx context.Context, frameID, actorID, orderID uuid.UUID) error {
	return change(ctx, frameID, 0, movement{kind: "reserve", reason: "Order confirmed", reserved: 1, actorID: &actorID, orderID: &orderID})
}

func Release(ctx context.Context, frameID, actorID, orderID uuid.UUID, reason string) error {
	return change(ctx, frameID, 0, movement{kind: "release", reason: reason, reserved: -1, actorID: &actorID, orderID: &orderID})
}

func Consume(ctx context.Context, frameID, actorID, orderID uuid.UUID) error {
	return change(ctx, frameID, 0, movement{kind: "handover", reason: "Order handed over", onHand: -1, reserved: -1, actorID: &actorID, orderID: &orderID})
}

func RecordOpening(ctx context.Context, frameID uuid.UUID, units int64, actorID *uuid.UUID) error {
	return record(ctx, frameID, units, 0, movement{kind: "opening", reason: "Initial catalog stock", onHand: units, actorID: actorID})
}

func change(ctx context.Context, frameID uuid.UUID, version int64, entry movement) error {
	query := db.Table("dispensing_frames").WhereEq("id", frameID).
		WhereRaw("on_hand + ? BETWEEN reserved + ? AND 1000000", entry.onHand, entry.reserved).
		WhereRaw("reserved + ? >= 0", entry.reserved)
	if version != 0 {
		query = query.WhereEq("stock_version", version)
	}
	count, err := query.Update(ctx, db.Values{
		"on_hand": db.Raw("on_hand + ?", entry.onHand), "reserved": db.Raw("reserved + ?", entry.reserved),
		"stock_version": db.Raw("stock_version + 1"),
	})
	if err != nil {
		return err
	}
	if count != 1 {
		return ErrBalance
	}
	balance, err := db.Table("dispensing_frames").WhereEq("id", frameID).First[struct{ OnHand, Reserved int64 }](ctx)
	if err != nil {
		return err
	}
	return record(ctx, frameID, balance.OnHand, balance.Reserved, entry)
}

func record(ctx context.Context, frameID uuid.UUID, onHand, reserved int64, entry movement) error {
	return db.Table("frame_stock_movements").Insert(ctx, db.Values{
		"id": uuid.NewV7(), "frame_id": frameID, "actor_id": entry.actorID, "order_id": entry.orderID,
		"kind": entry.kind, "reason": entry.reason, "on_hand_delta": entry.onHand, "reserved_delta": entry.reserved,
		"on_hand_after": onHand, "reserved_after": reserved, "recorded_at": time.Now().UTC(),
	})
}
