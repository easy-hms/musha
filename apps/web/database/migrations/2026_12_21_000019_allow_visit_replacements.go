package migrations

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

func allowVisitReplacements(ctx context.Context) error {
	if err := schema.Alter(ctx, "visit_invoices", func(table *schema.Blueprint) {
		table.DropUnique("visit_invoices_visit_id_unique")
		table.ForeignID("replaces_id").Nullable().References("visit_invoices")
		table.Unique("replaces_id")
		table.Index("visit_id", "id")
	}); err != nil {
		return err
	}
	if err := schema.Alter(ctx, "dispensing_orders", func(table *schema.Blueprint) {
		table.DropUnique("dispensing_orders_visit_id_unique")
		table.ForeignID("replaces_id").Nullable().References("dispensing_orders")
		table.Unique("replaces_id")
		table.Index("visit_id", "id")
	}); err != nil {
		return err
	}
	for _, statement := range []string{
		`UPDATE dispensing_orders SET cancelled_at = (SELECT voided_at FROM visit_invoices WHERE id = invoice_id), version = version + 1
		 WHERE confirmed_at IS NULL AND cancelled_at IS NULL AND invoice_id IN (SELECT id FROM visit_invoices WHERE voided_at IS NOT NULL)`,
		`CREATE UNIQUE INDEX visit_invoices_current ON visit_invoices (visit_id) WHERE voided_at IS NULL`,
		`CREATE UNIQUE INDEX dispensing_orders_current ON dispensing_orders (visit_id) WHERE cancelled_at IS NULL`,
	} {
		if _, err := db.Exec(ctx, statement); err != nil {
			return err
		}
	}
	return nil
}
