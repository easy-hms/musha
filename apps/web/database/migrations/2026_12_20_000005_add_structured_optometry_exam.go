package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addStructuredOptometryExam(ctx context.Context) error {
	if err := schema.Alter(ctx, "optometry_exams", func(table *schema.Blueprint) {
		for _, column := range []string{
			"chief_complaint", "history_notes", "ocular_history", "medical_history", "family_ocular_history",
			"medications", "allergies", "visual_needs", "assessment", "plan", "advice", "recall_date",
		} {
			table.Text(column).Nullable()
		}
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "optometry_exam_readings", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("exam_id").References("optometry_exams")
		table.String("kind")
		table.String("eye")
		table.Boolean("not_measured").Default(false)
		table.Integer("sphere_hundredths").Nullable()
		table.Integer("cylinder_hundredths").Nullable()
		table.Integer("axis").Nullable()
		table.Integer("add_hundredths").Nullable()
		table.String("distance_acuity").Nullable()
		table.String("near_acuity").Nullable()
		table.Unique("exam_id", "kind", "eye")
		table.Check("exam_reading_kind", "kind IN ('unaided', 'previous', 'auto', 'subjective')")
		table.Check("exam_reading_eye", "eye IN ('right', 'left')")
		table.Check("exam_reading_axis", "axis BETWEEN 0 AND 180")
		table.Check("exam_reading_not_measured", "NOT not_measured OR (sphere_hundredths IS NULL AND cylinder_hundredths IS NULL AND axis IS NULL AND add_hundredths IS NULL AND distance_acuity IS NULL AND near_acuity IS NULL)")
		table.Check("exam_reading_unaided", "kind <> 'unaided' OR (sphere_hundredths IS NULL AND cylinder_hundredths IS NULL AND axis IS NULL AND add_hundredths IS NULL)")
	})
}
