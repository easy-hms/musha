package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addExamHealthFindings(ctx context.Context) error {
	if err := schema.Alter(ctx, "optometry_exams", func(table *schema.Blueprint) {
		for _, column := range []string{"cover_distance", "cover_near", "near_point", "stereopsis", "colour_vision", "contrast", "notes"} {
			table.Text("binocular_" + column).Nullable()
		}
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "optometry_ocular_findings", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("exam_id").References("optometry_exams")
		table.String("eye")
		table.Boolean("not_examined").Default(false)
		table.Text("anterior").Nullable()
		table.Text("optic_nerve").Nullable()
		table.Text("retina").Nullable()
		table.Integer("iop_hundredths").Nullable()
		table.String("iop_method").Nullable()
		table.String("iop_time").Nullable()
		table.Unique("exam_id", "eye")
		table.Check("ocular_eye", "eye IN ('right', 'left')")
		table.Check("ocular_iop_value", "iop_hundredths >= 0")
		table.Check("ocular_iop_metadata", "iop_hundredths IS NOT NULL OR (iop_method IS NULL AND iop_time IS NULL)")
		table.Check("ocular_not_examined", "NOT not_examined OR (anterior IS NULL AND optic_nerve IS NULL AND retina IS NULL AND iop_hundredths IS NULL)")
	})
}
