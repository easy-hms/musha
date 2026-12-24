package optometry

import (
	"context"
	"errors"
	"maps"
	"time"
	"uuid"

	"go.laravel.com/db"

	"app/features/users"
)

var ErrExamChanged = errors.New("the exam has changed; review its current state and try again")

func EditExam(ctx context.Context, user *users.User) error { return users.ViewClinicalVisit(ctx, user) }

type Exam struct {
	ID          uuid.UUID  `json:"-"`
	History     *string    `json:"history"`
	Findings    *string    `json:"findings"`
	FinalizedAt *time.Time `json:"finalizedAt" db:"finalized_at"`
	Version     int64      `json:"version"`
	ClinicalDetails
	BinocularVision `json:"binocular"`
	Ocular          []OcularFinding `json:"ocular" db:"-"`
	Readings        []Reading       `json:"readings" db:"-"`
}

func ForVisit(ctx context.Context, visitID uuid.UUID) (Exam, error) {
	var exam Exam
	err := db.Transaction(ctx, func(ctx context.Context) error {
		var err error
		exam, err = db.Table("optometry_exams").WhereEq("visit_id", visitID).First[Exam](ctx)
		if err != nil {
			return err
		}
		exam.Readings, err = db.Table("optometry_exam_readings").WhereEq("exam_id", exam.ID).Get[Reading](ctx)
		if err != nil {
			return err
		}
		exam.Ocular, err = db.Table("optometry_ocular_findings").WhereEq("exam_id", exam.ID).Get[OcularFinding](ctx)
		return err
	})
	return exam, err
}

func OpenDraft(ctx context.Context, visitID uuid.UUID) error {
	return db.Table("optometry_exams").Insert(ctx, db.Values{"id": uuid.NewV7(), "visit_id": visitID})
}

func HasFinalizedExam(ctx context.Context, visitID uuid.UUID) (bool, error) {
	return db.Table("optometry_exams").WhereEq("visit_id", visitID).WhereNotNull("finalized_at").Exists(ctx)
}

func Save(ctx context.Context, visitID, actorID uuid.UUID, form ExamInput) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		query := db.Table("optometry_exams").WhereEq("visit_id", visitID)
		values := form.ClinicalDetails.values()
		binocular := form.Binocular.values()
		maps.Copy(values, binocular)
		values["version"] = form.Version + 1
		values["recorded_by"] = actorID
		if form.Intent == "finalize" {
			values["finalized_at"] = time.Now().UTC()
		}
		updated, err := db.Table("optometry_exams").WhereEq("visit_id", visitID).
			WhereEq("version", form.Version).WhereNull("finalized_at").Update(ctx, values)
		if err != nil {
			return err
		}
		if updated != 1 {
			return ErrExamChanged
		}
		exam, err := query.First[Exam](ctx)
		if err != nil {
			return err
		}
		hasClinicalEntry := form.ClinicalDetails.hasDetails() || hasNotes(binocular) || hasText(exam.History) || hasText(exam.Findings)
		var rows []db.Values
		for _, reading := range form.Readings {
			measured := reading.hasMeasurements()
			hasClinicalEntry = hasClinicalEntry || measured
			if reading.NotMeasured || measured {
				rows = append(rows, reading.values(exam.ID))
			}
		}
		var ocular []db.Values
		for _, finding := range form.Ocular {
			recorded := finding.hasFindings()
			hasClinicalEntry = hasClinicalEntry || recorded
			if finding.NotExamined || recorded {
				ocular = append(ocular, finding.values(exam.ID))
			}
		}
		if form.Intent == "finalize" && !hasClinicalEntry {
			return ErrEmptyExam
		}
		if err := replaceExamRows(ctx, "optometry_exam_readings", exam.ID, rows); err != nil {
			return err
		}
		return replaceExamRows(ctx, "optometry_ocular_findings", exam.ID, ocular)
	})
}

func replaceExamRows(ctx context.Context, table string, examID uuid.UUID, rows []db.Values) error {
	if _, err := db.Table(table).WhereEq("exam_id", examID).Delete(ctx); err != nil {
		return err
	}
	if len(rows) == 0 {
		return nil
	}
	for _, row := range rows {
		row["id"] = uuid.NewV7()
	}
	return db.Table(table).Insert(ctx, rows...)
}
