package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addAppointmentOutcomes(ctx context.Context) error {
	return schema.Alter(ctx, "patient_appointments", func(table *schema.Blueprint) {
		table.ForeignID("visit_id").Nullable().References("visits")
		table.ForeignID("replaces_id").Nullable().References("patient_appointments")
		table.ForeignID("recall_exam_id").Nullable().References("optometry_exams")
		table.ForeignID("resolved_by").Nullable().References("users")
		table.Timestamp("resolved_at").Nullable()
		table.Unique("visit_id")
		table.Unique("replaces_id")
		table.Unique("recall_exam_id")
	})
}
