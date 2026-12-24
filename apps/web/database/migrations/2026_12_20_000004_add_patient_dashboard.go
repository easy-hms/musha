package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addPatientDashboard(ctx context.Context) error {
	if err := schema.Alter(ctx, "patients", func(table *schema.Blueprint) {
		table.BigInteger("demographics_version").Default(1)
	}); err != nil {
		return err
	}
	if err := schema.Create(ctx, "patient_demographics_changes", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("patient_id").References("patients")
		table.ForeignUUID("actor_id").References("users")
		table.BigInteger("version")
		table.String("fields")
		table.Timestamp("created_at")
		table.Unique("patient_id", "version")
	}); err != nil {
		return err
	}
	if err := schema.Create(ctx, "patient_appointments", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("patient_id").References("patients")
		table.String("starts_at")
		table.String("status").Default("scheduled")
		table.ForeignUUID("scheduled_by").References("users")
		table.ForeignUUID("cancelled_by").Nullable().References("users")
		table.Timestamp("cancelled_at").Nullable()
		table.Timestamp("created_at")
		table.Index("patient_id", "starts_at", "id")
	}); err != nil {
		return err
	}
	return schema.Alter(ctx, "visits", func(table *schema.Blueprint) {
		table.Index("patient_id", "checked_in_at", "id")
	})
}
