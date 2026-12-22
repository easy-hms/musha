package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createConsultationWorkflow(ctx context.Context) error {
	if err := schema.Alter(ctx, "users", func(table *schema.Blueprint) {
		table.String("role").Default("staff")
	}); err != nil {
		return err
	}
	if err := schema.Create(ctx, "visits", func(table *schema.Blueprint) {
		table.ID()
		table.String("stage")
		table.BigInteger("version").Default(1)
	}); err != nil {
		return err
	}
	if err := schema.Create(ctx, "optometry_exams", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("visit_id").Unique().References("visits")
		table.Timestamp("finalized_at").Nullable()
	}); err != nil {
		return err
	}
	return schema.Create(ctx, "visit_transitions", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("visit_id").References("visits")
		table.ForeignID("actor_id").References("users")
		table.String("action")
		table.String("from_stage")
		table.String("to_stage")
		table.BigInteger("from_version")
		table.Timestamp("created_at")
		table.Unique("visit_id", "from_version")
	})
}
