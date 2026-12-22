package prescriptions

import (
	"context"

	"go.laravel.com/db"
)

type IssuedOptics struct {
	ID   int64       `json:"id"`
	Eyes []eyeValues `json:"eyes" db:"-"`
}

func IssuedOpticsForVisit(ctx context.Context, visitID int64) (IssuedOptics, error) {
	issued, err := db.Table("prescriptions").Join("optometry_exams", "optometry_exams.id", "=", "prescriptions.exam_id").
		WhereEq("optometry_exams.visit_id", visitID).WhereNotNull("prescriptions.issued_at").
		Select("prescriptions.id").OrderByDesc("prescriptions.id").First[IssuedOptics](ctx)
	if err != nil {
		return issued, err
	}
	return IssuedOpticsByID(ctx, issued.ID)
}

func IssuedOpticsByID(ctx context.Context, prescriptionID int64) (IssuedOptics, error) {
	eyes, err := db.Table("prescription_eyes").WhereEq("prescription_id", prescriptionID).Get[eyeValues](ctx)
	return IssuedOptics{ID: prescriptionID, Eyes: eyes}, err
}
