package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addAppointmentOutcomes(ctx context.Context) error {
	return schema.Alter(ctx, "patient_appointments", func(table *schema.Blueprint) {
		table.ForeignUUID("visit_id").Nullable().References("visits")
		table.ForeignUUID("replaces_id").Nullable().References("patient_appointments")
		table.ForeignUUID("recall_exam_id").Nullable().References("optometry_exams")
		table.ForeignUUID("resolved_by").Nullable().References("users")
		table.Timestamp("resolved_at").Nullable()
		table.Unique("visit_id")
		table.Unique("replaces_id")
		table.Unique("recall_exam_id")
	})
}
