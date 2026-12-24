package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addFrameInventory(ctx context.Context) error {
	if err := schema.Alter(ctx, "dispensing_frames", func(table *schema.Blueprint) {
		table.BigInteger("stock_version").Default(1)
		table.Integer("low_stock_threshold").Default(0)
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "frame_stock_movements", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("frame_id").References("dispensing_frames")
		table.ForeignUUID("actor_id").Nullable().References("users")
		table.ForeignUUID("order_id").Nullable().References("dispensing_orders")
		table.String("kind")
		table.Text("reason")
		table.Integer("on_hand_delta")
		table.Integer("reserved_delta")
		table.Integer("on_hand_after")
		table.Integer("reserved_after")
		table.Timestamp("recorded_at")
		table.Index("frame_id", "id")
	})
}
