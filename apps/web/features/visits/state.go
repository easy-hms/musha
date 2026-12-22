package visits

import "go.laravel.com/model"

const (
	Consulting            = "consulting"
	ConsultationCompleted = "consultation_completed"
)

type Visit struct {
	model.Model
	ID        int64  `json:"id"`
	Stage     string `json:"stage"`
	Version   int64  `json:"version"`
	PatientID *int64 `json:"patientId" db:"patient_id"`
}

func (visit Visit) canCompleteConsultation() bool {
	return visit.Stage == Consulting
}
