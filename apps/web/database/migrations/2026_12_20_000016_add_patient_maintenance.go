package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addPatientMaintenance(ctx context.Context) error {
	if err := schema.Alter(ctx, "patients", func(table *schema.Blueprint) {
		table.Timestamp("archived_at").Nullable()
		table.ForeignID("merged_into_id").Nullable().References("patients")
		table.Index("archived_at")
	}); err != nil {
		return err
	}
	if err := schema.Create(ctx, "patient_record_events", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("patient_id").References("patients")
		table.ForeignID("target_id").Nullable().References("patients")
		table.ForeignID("actor_id").References("users")
		table.String("kind")
		table.Text("reason")
		table.Timestamp("created_at")
		table.Index("patient_id", "id")
		table.Index("target_id")
	}); err != nil {
		return err
	}
	for _, name := range []string{"patient_coverages", "patient_referrals"} {
		if err := schema.Alter(ctx, name, func(table *schema.Blueprint) {
			table.ForeignID("supersedes_id").Nullable().References(name)
			table.Text("correction_reason").Nullable()
			table.Unique("supersedes_id")
		}); err != nil {
			return err
		}
	}
	if err := schema.Create(ctx, "patient_merge_items", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("event_id").References("patient_record_events")
		table.String("record_type")
		table.BigInteger("record_id")
		table.Unique("event_id", "record_type", "record_id")
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "referral_documents", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("referral_id").References("patient_referrals")
		table.String("name")
		table.String("extension")
		table.Binary("content")
		table.ForeignID("recorded_by").References("users")
		table.Timestamp("created_at")
		table.Index("referral_id", "id")
	})
}
