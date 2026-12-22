package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addClinicInstallation(ctx context.Context) error {
	return schema.Create(ctx, "clinic_installation", func(table *schema.Blueprint) {
		table.ID()
		table.String("name")
		table.Check("one_clinic_installation", "id = 1")
	})
}
