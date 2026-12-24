package visits

import (
	"uuid"

	"go.laravel.com/model"
)

const (
	Consulting            = "consulting"
	ConsultationCompleted = "consultation_completed"
)

type Visit struct {
	model.Model
	ID        uuid.UUID  `json:"id"`
	Number    int64      `json:"number"`
	Stage     string     `json:"stage"`
	Version   int64      `json:"version"`
	PatientID *uuid.UUID `json:"patientId" db:"patient_id"`
}

func (visit Visit) canCompleteConsultation() bool {
	return visit.Stage == Consulting
}
