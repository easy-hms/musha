package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addPrescriptions(ctx context.Context) error {
	if err := schema.Create(ctx, "prescriptions", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.BigInteger("number").Unique()
		table.ForeignUUID("exam_id").Unique().References("optometry_exams")
		table.BigInteger("version").Default(1)
		table.Text("instructions").Nullable()
		table.ForeignUUID("recorded_by").References("users")
		table.ForeignUUID("issued_by").Nullable().References("users")
		table.Timestamp("issued_at").Nullable()
		table.Check("prescription_issuance", "(issued_at IS NULL) = (issued_by IS NULL)")
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "prescription_eyes", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("prescription_id").References("prescriptions")
		table.String("eye")
		table.Integer("sphere_hundredths").Nullable()
		table.Integer("cylinder_hundredths").Nullable()
		table.Integer("axis").Nullable()
		table.Integer("add_hundredths").Nullable()
		table.Unique("prescription_id", "eye")
		table.Check("prescription_eye", "eye IN ('right', 'left')")
		table.Check("prescription_axis", "axis BETWEEN 0 AND 180")
	})
}
