package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addStaffSetupLinks(ctx context.Context) error {
	return schema.Alter(ctx, "users", func(table *schema.Blueprint) {
		table.String("setup_token_digest").Nullable().Unique()
		table.Timestamp("setup_token_expires_at").Nullable()
	})
}
