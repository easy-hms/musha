package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addConsultationBilling(ctx context.Context) error {
	if err := schema.Create(ctx, "visit_invoices", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.BigInteger("number").Unique()
		table.ForeignUUID("visit_id").Unique().References("visits")
		table.String("currency")
		table.BigInteger("total_minor")
		table.BigInteger("paid_minor").Default(0)
		table.ForeignUUID("created_by").References("users")
		table.Timestamp("created_at")
		table.Check("invoice_amounts", "total_minor > 0 AND paid_minor BETWEEN 0 AND total_minor")
	}); err != nil {
		return err
	}
	if err := schema.Create(ctx, "visit_invoice_lines", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("invoice_id").References("visit_invoices")
		table.String("kind")
		table.String("description")
		table.BigInteger("amount_minor")
		table.Index("invoice_id")
		table.Check("invoice_line_amount", "amount_minor > 0")
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "visit_payments", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("invoice_id").References("visit_invoices")
		table.String("submission_key")
		table.BigInteger("amount_minor")
		table.ForeignUUID("recorded_by").References("users")
		table.Timestamp("created_at")
		table.Unique("invoice_id", "submission_key")
		table.Check("payment_amount", "amount_minor > 0")
	})
}
