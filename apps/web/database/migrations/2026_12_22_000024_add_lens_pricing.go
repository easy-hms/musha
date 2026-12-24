package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addLensPricing(ctx context.Context) error {
	if err := schema.Alter(ctx, "dispensing_lens_packages", func(table *schema.Blueprint) {
		table.BigInteger("tint_minor").Default(0)
	}); err != nil {
		return err
	}
	if err := schema.Alter(ctx, "dispensing_orders", func(table *schema.Blueprint) {
		table.BigInteger("lens_tint_minor").Default(0)
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "lens_price_bands", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("lens_id").References("dispensing_lens_packages")
		table.Integer("max_sphere")
		table.Integer("max_cylinder")
		table.BigInteger("price_minor")
		table.Unique("lens_id", "max_sphere", "max_cylinder")
		table.Check("lens_band_bounds", "max_sphere BETWEEN 0 AND 9999 AND max_cylinder BETWEEN 0 AND 9999 AND price_minor BETWEEN 1 AND 999999999")
	})
}
