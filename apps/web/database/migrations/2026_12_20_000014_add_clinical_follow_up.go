package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addClinicalFollowUp(ctx context.Context) error {
	if err := schema.Create(ctx, "optometry_exam_amendments", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("exam_id").References("optometry_exams")
		table.String("section")
		table.Text("correction")
		table.Text("reason")
		table.ForeignUUID("signed_by").References("users")
		table.Timestamp("created_at")
		table.Index("exam_id", "id")
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "outgoing_referrals", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.BigInteger("number").Unique()
		table.ForeignUUID("exam_id").References("optometry_exams")
		table.String("recipient")
		table.String("urgency")
		table.Text("reason")
		table.ForeignUUID("issued_by").References("users")
		table.String("issuer_name")
		table.String("patient_name")
		table.String("patient_birth_date")
		table.Timestamp("created_at")
		table.Index("exam_id", "id")
	})
}
