package visits

import (
	"context"
	"errors"
	"time"
	"uuid"

	"go.laravel.com/db"

	"app/features/optometry"
)

const completeAction = "complete_consultation"

var (
	errVisitChanged = errors.New("the visit has changed; review its current state and try again")
	errExamRequired = errors.New("finalize the exam before completing the consultation")
)

func completeConsultation(ctx context.Context, visitID, actorID uuid.UUID, expectedVersion int64) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		replayed, err := db.Table("visit_transitions").WhereEq("visit_id", visitID).
			WhereEq("from_version", expectedVersion).WhereEq("action", completeAction).WhereEq("actor_id", actorID).Exists(ctx)
		if err != nil || replayed {
			return err
		}

		visit, err := db.Table("visits").WhereEq("id", visitID).First[Visit](ctx)
		if err != nil {
			return err
		}
		if visit.Version != expectedVersion || !visit.canCompleteConsultation() {
			return errVisitChanged
		}
		finalized, err := optometry.HasFinalizedExam(ctx, visitID)
		if err != nil {
			return err
		}
		if !finalized {
			return errExamRequired
		}

		updated, err := db.Table("visits").WhereEq("id", visitID).WhereEq("stage", Consulting).
			WhereEq("version", expectedVersion).Update(ctx, db.Values{
			"stage": ConsultationCompleted, "version": expectedVersion + 1,
		})
		if err != nil {
			return err
		}
		if updated != 1 {
			return errVisitChanged
		}
		return db.Table("visit_transitions").Insert(ctx, db.Values{
			"id": uuid.NewV7(), "visit_id": visitID, "actor_id": actorID, "action": completeAction,
			"from_stage": Consulting, "to_stage": ConsultationCompleted,
			"from_version": expectedVersion, "created_at": time.Now().UTC(),
		})
	})
}
