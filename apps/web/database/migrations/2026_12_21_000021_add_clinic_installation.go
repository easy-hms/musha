package migrations

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/schema"
	"go.laravel.com/str"
)

// The clinic's identity is created with its database, so every install has one however its first admin is added.
func addClinicInstallation(ctx context.Context) error {
	err := schema.Create(ctx, "clinic_installation", func(table *schema.Blueprint) {
		table.ID()
		table.UUID("clinic_id").Unique()
		table.String("name").Nullable()
		table.String("timezone").Nullable()
		table.Check("one_clinic_installation", "id = 1")
	})
	if err != nil {
		return err
	}
	return db.Table("clinic_installation").Insert(ctx, db.Values{"id": 1, "clinic_id": str.UUID7()})
}
