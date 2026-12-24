package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addBillingExceptions(ctx context.Context) error {
	if err := schema.Alter(ctx, "visit_invoices", func(table *schema.Blueprint) {
		table.Timestamp("voided_at").Nullable()
	}); err != nil {
		return err
	}
	if err := schema.Alter(ctx, "dispensing_orders", func(table *schema.Blueprint) {
		table.Timestamp("cancelled_at").Nullable()
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "visit_invoice_events", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("invoice_id").References("visit_invoices")
		table.ForeignUUID("dispensing_order_id").Nullable().References("dispensing_orders")
		table.String("kind")
		table.String("submission_key").Nullable()
		table.BigInteger("amount_minor")
		table.String("reason")
		table.ForeignUUID("recorded_by").References("users")
		table.Timestamp("created_at")
		table.Unique("invoice_id", "submission_key")
		table.Unique("dispensing_order_id")
	})
}
