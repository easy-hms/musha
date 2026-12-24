package prescriptions

import (
	"context"
	"database/sql"
	"errors"
	"reflect"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/db"

	"app/features/clinic"
)

var (
	errRevisionReason = errors.New("Enter a reason for issuing a new prescription record.")
	errUnchanged      = errors.New("No prescription values changed. Reissue an unchanged copy instead.")
)

type prescriptionHistory struct {
	prescription
	Eyes []eyeValues `json:"eyes" db:"-"`
}

func prescriptionsForExam(examID uuid.UUID) *db.Query {
	return db.Table("prescriptions").LeftJoin("users", "users.id", "=", "prescriptions.issued_by").
		WhereEq("exam_id", examID).Select("prescriptions.*").SelectRaw("users.name AS issued_by_name").
		SelectRaw("(SELECT previous.number FROM prescriptions AS previous WHERE previous.id = prescriptions.supersedes_id) AS supersedes_number")
}

func historyForExam(ctx context.Context, examID, currentID uuid.UUID) ([]prescriptionHistory, error) {
	previous, err := prescriptionsForExam(examID).Where("prescriptions.id", "<>", currentID).
		WhereNotNull("issued_at").OrderByDesc("prescriptions.id").Get[prescriptionHistory](ctx)
	if err != nil {
		return nil, err
	}
	for index := range previous {
		previous[index].Eyes, err = db.Table("prescription_eyes").WhereEq("prescription_id", previous[index].ID).Get[eyeValues](ctx)
		if err != nil {
			return nil, err
		}
	}
	return previous, nil
}

func revise(ctx context.Context, examID, actorID uuid.UUID, input prescriptionInput, eyes []eyeValues) error {
	reason := strings.TrimSpace(input.RevisionReason)
	if reason == "" {
		return errRevisionReason
	}
	return db.TransactionWithAttempts(ctx, 3, func(ctx context.Context) error {
		previous, err := prescriptionsForExam(examID).WhereEq("prescriptions.id", input.SupersedesID).
			WhereNotNull("issued_at").First[prescription](ctx)
		if errors.Is(err, sql.ErrNoRows) {
			return errChanged
		}
		if err != nil {
			return err
		}
		currentEyes, err := db.Table("prescription_eyes").WhereEq("prescription_id", previous.ID).Get[eyeValues](ctx)
		if err != nil {
			return err
		}
		instructions := input.Instructions
		if input.Intent == "reissue" {
			instructions, eyes = previous.Instructions, currentEyes
		} else if reflect.DeepEqual(instructions, previous.Instructions) && reflect.DeepEqual(eyesBySide(eyes), eyesBySide(currentEyes)) {
			return errUnchanged
		}
		table := db.Table("prescriptions")
		count, err := table.InsertOrIgnore(ctx, db.Values{
			"id": uuid.NewV7(), "number": clinic.NextNumber("prescriptions"), "exam_id": examID, "instructions": instructions, "recorded_by": actorID, "issued_by": actorID,
			"issued_at": time.Now().UTC(), "supersedes_id": previous.ID, "revision_kind": input.Intent, "revision_reason": reason,
		})
		if err != nil {
			return err
		}
		if count != 1 {
			return errChanged
		}
		identifier, err := table.WhereEq("supersedes_id", previous.ID).Value[uuid.UUID](ctx, "id")
		if err != nil {
			return err
		}
		return insertEyes(ctx, identifier, eyes)
	})
}

func eyesBySide(eyes []eyeValues) map[string]eyeValues {
	indexed := make(map[string]eyeValues, len(eyes))
	for _, eye := range eyes {
		if eye.hasData() {
			indexed[eye.Eye] = eye
		}
	}
	return indexed
}
