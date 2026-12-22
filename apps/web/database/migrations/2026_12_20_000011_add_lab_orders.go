package migrations

import (
	"context"
	"go.laravel.com/schema"
)

func addLabOrders(ctx context.Context) error {
	if err := schema.Create(ctx, "lab_orders", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("dispensing_order_id").Unique().References("dispensing_orders")
		table.ForeignID("prescription_id").References("prescriptions")
		table.String("frame_label")
		table.String("lens_label")
		table.String("currency")
		table.BigInteger("frame_minor")
		table.BigInteger("lens_minor")
		table.ForeignID("submitted_by").References("users")
		table.Timestamp("submitted_at")
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "lab_order_eyes", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("lab_order_id").References("lab_orders")
		table.String("eye")
		table.Integer("sphere_hundredths").Nullable()
		table.Integer("cylinder_hundredths").Nullable()
		table.Integer("axis").Nullable()
		table.Integer("add_hundredths").Nullable()
		table.Unique("lab_order_id", "eye")
		table.Check("lab_eye", "eye IN ('right', 'left')")
	})
}
