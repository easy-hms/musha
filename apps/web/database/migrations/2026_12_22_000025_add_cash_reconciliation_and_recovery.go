package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addCashReconciliationAndRecovery(ctx context.Context) error {
	if err := schema.Alter(ctx, "users", func(table *schema.Blueprint) {
		table.String("recovery_token_digest").Nullable().Unique()
		table.Timestamp("recovery_token_expires_at").Nullable()
	}); err != nil {
		return err
	}
	if err := schema.Alter(ctx, "visit_payments", func(table *schema.Blueprint) {
		table.Index("created_at")
	}); err != nil {
		return err
	}
	if err := schema.Alter(ctx, "visit_invoice_events", func(table *schema.Blueprint) {
		table.Index("kind", "created_at")
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "cash_reconciliations", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.String("day")
		table.String("currency")
		table.String("ledger_snapshot")
		table.BigInteger("opening_minor")
		table.BigInteger("received_minor")
		table.BigInteger("refunded_minor")
		table.BigInteger("counted_minor")
		table.String("note")
		table.ForeignUUID("recorded_by").References("users")
		table.Timestamp("created_at")
		table.Index("day", "currency", "id")
	})
}
