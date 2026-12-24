package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addOrderFittingAndHandover(ctx context.Context) error {
	if err := schema.Alter(ctx, "dispensing_orders", func(table *schema.Blueprint) {
		table.Text("fitting").Default("{}")
	}); err != nil {
		return err
	}
	return schema.Alter(ctx, "lab_orders", func(table *schema.Blueprint) {
		table.Text("fitting").Default("{}")
		table.Timestamp("handed_over_at").Nullable()
		table.ForeignUUID("handed_over_by").Nullable().References("users")
		table.String("handover_method").Nullable()
	})
}
