package migrations

import (
	"context"

	"go.laravel.com/schema"
)

// session.CreateTable gives user_id an integer column, but staff accounts have UUID keys.
func createSessionsTable(ctx context.Context) error {
	return schema.Create(ctx, "sessions", func(table *schema.Blueprint) {
		table.String("id").Primary()
		table.UUID("user_id").Nullable().Index()
		table.String("ip_address").Length(45).Nullable()
		table.Text("user_agent").Nullable()
		table.LongText("payload")
		table.Timestamp("last_activity").Index()
	})
}
