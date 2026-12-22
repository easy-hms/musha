package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addPatientContacts(ctx context.Context) error {
	return schema.Alter(ctx, "patients", func(table *schema.Blueprint) {
		table.String("phone").Nullable()
		table.String("email").Nullable()
	})
}
