package patients

import (
	"time"

	"go.laravel.com/model"
)

type Patient struct {
	model.Model
	ID                  int64      `json:"id"`
	FirstName           string     `json:"firstName" db:"first_name"`
	LastName            string     `json:"lastName" db:"last_name"`
	BirthDate           string     `json:"birthDate" db:"birth_date"`
	Phone               *string    `json:"-"`
	Email               *string    `json:"-"`
	DemographicsVersion int64      `json:"-" db:"demographics_version"`
	ArchivedAt          *time.Time `json:"archivedAt" db:"archived_at"`
	MergedIntoID        *int64     `json:"mergedIntoId" db:"merged_into_id"`
}
