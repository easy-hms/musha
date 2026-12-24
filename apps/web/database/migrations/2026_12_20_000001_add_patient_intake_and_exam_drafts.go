package migrations

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

func addPatientIntakeAndExamDrafts(ctx context.Context) error {
	if err := schema.Create(ctx, "patients", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.BigInteger("number").Unique()
		table.String("first_name")
		table.String("last_name")
		table.String("birth_date")
		table.Timestamps()
	}); err != nil {
		return err
	}
	if err := schema.Alter(ctx, "visits", func(table *schema.Blueprint) {
		table.ForeignUUID("patient_id").Nullable().References("patients")
		table.ForeignUUID("checked_in_by").Nullable().References("users")
		table.Timestamp("checked_in_at").Nullable()
	}); err != nil {
		return err
	}
	if err := schema.Alter(ctx, "optometry_exams", func(table *schema.Blueprint) {
		table.Text("history").Nullable()
		table.Text("findings").Nullable()
		table.BigInteger("version").Default(1)
		table.ForeignUUID("recorded_by").Nullable().References("users")
	}); err != nil {
		return err
	}
	_, err := db.Exec(ctx, "CREATE UNIQUE INDEX visits_one_active_per_patient ON visits (patient_id) WHERE stage = 'consulting'")
	return err
}
