package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addLabFulfillment(ctx context.Context) error {
	if err := schema.Alter(ctx, "lab_orders", func(table *schema.Blueprint) {
		table.String("fulfillment_status").Default("queued")
		table.Integer("fulfillment_revision").Default(0)
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "lab_order_events", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("lab_order_id").References("lab_orders")
		table.ForeignUUID("recorded_by").References("users")
		table.String("action")
		table.Text("note")
		table.Timestamp("recorded_at")
		table.Index("lab_order_id")
	})
}
