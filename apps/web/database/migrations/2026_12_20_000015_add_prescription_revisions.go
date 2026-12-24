package migrations

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

func addPrescriptionRevisions(ctx context.Context) error {
	if err := schema.Alter(ctx, "prescriptions", func(table *schema.Blueprint) {
		table.ForeignUUID("supersedes_id").Nullable().References("prescriptions")
		table.Text("revision_reason").Nullable()
		table.String("revision_kind").Nullable()
		table.Unique("supersedes_id")
		table.DropUnique("prescriptions_exam_id_unique")
	}); err != nil {
		return err
	}
	_, err := db.Exec(ctx, `CREATE UNIQUE INDEX prescriptions_exam_original_unique ON prescriptions (exam_id) WHERE supersedes_id IS NULL`)
	return err
}
