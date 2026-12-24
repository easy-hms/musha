package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addIntakeDetails(ctx context.Context) error {
	if err := schema.Create(ctx, "patient_coverages", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("patient_id").References("patients")
		table.Index("patient_id")
		table.String("provider")
		table.String("plan").Nullable()
		table.String("member_id")
		table.String("relationship")
		table.String("policyholder").Nullable()
		table.String("status").Default("recorded")
		table.ForeignUUID("recorded_by").References("users")
		table.Timestamp("created_at")
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "patient_referrals", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("patient_id").References("patients")
		table.Index("patient_id")
		table.ForeignUUID("visit_id").Nullable().References("visits")
		table.String("source")
		table.String("referrer").Nullable()
		table.String("referral_date").Nullable()
		table.Text("reason").Nullable()
		table.ForeignUUID("recorded_by").References("users")
		table.Timestamp("created_at")
	})
}
