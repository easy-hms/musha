package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addPatientMaintenance(ctx context.Context) error {
	if err := schema.Alter(ctx, "patients", func(table *schema.Blueprint) {
		table.Timestamp("archived_at").Nullable()
		table.ForeignUUID("merged_into_id").Nullable().References("patients")
		table.Index("archived_at")
	}); err != nil {
		return err
	}
	if err := schema.Create(ctx, "patient_record_events", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("patient_id").References("patients")
		table.ForeignUUID("target_id").Nullable().References("patients")
		table.ForeignUUID("actor_id").References("users")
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
			table.ForeignUUID("supersedes_id").Nullable().References(name)
			table.Text("correction_reason").Nullable()
			table.Unique("supersedes_id")
		}); err != nil {
			return err
		}
	}
	if err := schema.Create(ctx, "patient_merge_items", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("event_id").References("patient_record_events")
		table.String("record_type")
		table.UUID("record_id")
		table.Unique("event_id", "record_type", "record_id")
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "referral_documents", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("referral_id").References("patient_referrals")
		table.String("name")
		table.String("extension")
		table.Binary("content")
		table.ForeignUUID("recorded_by").References("users")
		table.Timestamp("created_at")
		table.Index("referral_id", "id")
	})
}
