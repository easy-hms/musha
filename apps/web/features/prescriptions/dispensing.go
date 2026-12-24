package prescriptions

import (
	"context"
	"uuid"

	"go.laravel.com/db"
)

type IssuedOptics struct {
	ID     uuid.UUID   `json:"id"`
	Number int64       `json:"number"`
	Eyes   []eyeValues `json:"eyes" db:"-"`
}

func IssuedOpticsForVisit(ctx context.Context, visitID uuid.UUID) (IssuedOptics, error) {
	issued, err := db.Table("prescriptions").Join("optometry_exams", "optometry_exams.id", "=", "prescriptions.exam_id").
		WhereEq("optometry_exams.visit_id", visitID).WhereNotNull("prescriptions.issued_at").
		Select("prescriptions.id").OrderByDesc("prescriptions.id").First[IssuedOptics](ctx)
	if err != nil {
		return issued, err
	}
	return IssuedOpticsByID(ctx, issued.ID)
}

func IssuedOpticsByID(ctx context.Context, prescriptionID uuid.UUID) (IssuedOptics, error) {
	number, err := db.Table("prescriptions").WhereEq("id", prescriptionID).Value[int64](ctx, "number")
	if err != nil {
		return IssuedOptics{}, err
	}
	eyes, err := db.Table("prescription_eyes").WhereEq("prescription_id", prescriptionID).Get[eyeValues](ctx)
	return IssuedOptics{ID: prescriptionID, Number: number, Eyes: eyes}, err
}
