package optometry

import (
	"context"
	"database/sql"
	"errors"
	"time"
	"uuid"

	"go.laravel.com/db"
)

type PreviousExam struct {
	ExamID      uuid.UUID          `json:"-" db:"exam_id"`
	VisitID     uuid.UUID          `json:"visitId" db:"visit_id"`
	VisitNumber int64              `json:"visitNumber" db:"visit_number"`
	FinalizedAt time.Time          `json:"finalizedAt" db:"finalized_at"`
	Readings    []Reading          `json:"readings" db:"-"`
	Pressures   []PreviousPressure `json:"pressures" db:"-"`
}

type PreviousPressure struct {
	Eye           string  `json:"eye"`
	NotExamined   bool    `json:"notExamined" db:"not_examined"`
	IOPHundredths *int64  `json:"iopHundredths" db:"iop_hundredths"`
	IOPMethod     *string `json:"iopMethod" db:"iop_method"`
	IOPTime       *string `json:"iopTime" db:"iop_time"`
}

func PreviousFinalized(ctx context.Context, patientID, visitID uuid.UUID) (*PreviousExam, error) {
	previous, err := db.Table("optometry_exams").Join("visits", "visits.id", "=", "optometry_exams.visit_id").
		WhereEq("visits.patient_id", patientID).Where("visits.id", "<", visitID).WhereNotNull("optometry_exams.finalized_at").
		Select("optometry_exams.visit_id", "optometry_exams.finalized_at").SelectRaw("optometry_exams.id AS exam_id, visits.number AS visit_number").
		OrderByDesc("visits.id").First[PreviousExam](ctx)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	previous.Readings, err = db.Table("optometry_exam_readings").WhereEq("exam_id", previous.ExamID).
		WhereEq("kind", "subjective").Get[Reading](ctx)
	if err != nil {
		return nil, err
	}
	previous.Pressures, err = db.Table("optometry_ocular_findings").WhereEq("exam_id", previous.ExamID).
		Select("eye", "not_examined", "iop_hundredths", "iop_method", "iop_time").Get[PreviousPressure](ctx)
	if err != nil {
		return nil, err
	}
	return &previous, nil
}
