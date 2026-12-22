package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addDispensing(ctx context.Context) error {
	if err := schema.Create(ctx, "dispensing_frames", func(table *schema.Blueprint) {
		catalogColumns(table)
		table.Integer("on_hand")
		table.Integer("reserved").Default(0)
		table.Check("frame_stock", "on_hand >= 0 AND reserved BETWEEN 0 AND on_hand")
	}); err != nil {
		return err
	}
	if err := schema.Create(ctx, "dispensing_lens_packages", catalogColumns); err != nil {
		return err
	}
	if err := schema.Create(ctx, "dispensing_orders", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("visit_id").Unique().References("visits")
		table.ForeignID("prescription_id").References("prescriptions")
		table.ForeignID("invoice_id").References("visit_invoices")
		table.ForeignID("frame_id").References("dispensing_frames")
		table.ForeignID("lens_id").References("dispensing_lens_packages")
		table.String("currency")
		table.String("frame_label")
		table.String("lens_label")
		table.BigInteger("frame_minor")
		table.BigInteger("lens_minor")
		table.BigInteger("version").Default(1)
		table.ForeignID("recorded_by").References("users")
		table.ForeignID("confirmed_by").Nullable().References("users")
		table.Timestamp("confirmed_at").Nullable()
		table.Check("dispensing_prices", "frame_minor > 0 AND lens_minor > 0")
		table.Check("dispensing_confirmation", "(confirmed_at IS NULL) = (confirmed_by IS NULL)")
	}); err != nil {
		return err
	}
	return schema.Alter(ctx, "visit_invoice_lines", func(table *schema.Blueprint) {
		table.ForeignID("dispensing_order_id").Nullable().References("dispensing_orders")
		table.Unique("dispensing_order_id")
	})
}

func catalogColumns(table *schema.Blueprint) {
	table.ID()
	table.String("code").Unique()
	table.String("name")
	table.String("currency")
	table.BigInteger("price_minor")
	table.Index("currency", "name")
	table.Check("catalog_price", "price_minor > 0")
}
