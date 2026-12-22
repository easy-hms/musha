package migrations

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

func addFrameInventory(ctx context.Context) error {
	if err := schema.Alter(ctx, "dispensing_frames", func(table *schema.Blueprint) {
		table.BigInteger("stock_version").Default(1)
		table.Integer("low_stock_threshold").Default(0)
	}); err != nil {
		return err
	}
	if err := schema.Create(ctx, "frame_stock_movements", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("frame_id").References("dispensing_frames")
		table.ForeignID("actor_id").Nullable().References("users")
		table.ForeignID("order_id").Nullable().References("dispensing_orders")
		table.String("kind")
		table.Text("reason")
		table.Integer("on_hand_delta")
		table.Integer("reserved_delta")
		table.Integer("on_hand_after")
		table.Integer("reserved_after")
		table.Timestamp("recorded_at")
		table.Index("frame_id", "id")
	}); err != nil {
		return err
	}
	_, err := db.Exec(ctx, `INSERT INTO frame_stock_movements
		(frame_id, kind, reason, on_hand_delta, reserved_delta, on_hand_after, reserved_after, recorded_at)
		SELECT id, 'opening', 'Balance at inventory upgrade', on_hand, reserved, on_hand, reserved, CURRENT_TIMESTAMP
		FROM dispensing_frames`)
	return err
}
