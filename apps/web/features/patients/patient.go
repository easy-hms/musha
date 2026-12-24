package patients

import (
	"time"
	"uuid"

	"go.laravel.com/model"
)

type Patient struct {
	model.Model
	ID                  uuid.UUID  `json:"id"`
	Number              int64      `json:"number"`
	FirstName           string     `json:"firstName" db:"first_name"`
	LastName            string     `json:"lastName" db:"last_name"`
	BirthDate           string     `json:"birthDate" db:"birth_date"`
	Phone               *string    `json:"-"`
	Email               *string    `json:"-"`
	DemographicsVersion int64      `json:"-" db:"demographics_version"`
	ArchivedAt          *time.Time `json:"archivedAt" db:"archived_at"`
	MergedIntoID        *uuid.UUID `json:"mergedIntoId" db:"merged_into_id"`
}
