package migrations

import (
	"context"
	"go.laravel.com/schema"
)

func addStaffAccessLifecycle(ctx context.Context) error {
	return schema.Alter(ctx, "users", func(table *schema.Blueprint) {
		table.Timestamp("disabled_at").Nullable()
		table.BigInteger("session_generation").Default(0)
	})
}
