package optometry

import (
	"errors"
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
)

var ErrEmptyExam = errors.New("Record at least one clinical note, finding, measurement, or plan before finalizing.")

type ClinicalDetails struct {
	ChiefComplaint      *string `json:"chiefComplaint" db:"chief_complaint"`
	HistoryNotes        *string `json:"historyNotes" db:"history_notes"`
	OcularHistory       *string `json:"ocularHistory" db:"ocular_history"`
	MedicalHistory      *string `json:"medicalHistory" db:"medical_history"`
	FamilyOcularHistory *string `json:"familyOcularHistory" db:"family_ocular_history"`
	Medications         *string `json:"medications"`
	Allergies           *string `json:"allergies"`
	VisualNeeds         *string `json:"visualNeeds" db:"visual_needs"`
	Assessment          *string `json:"assessment"`
	Plan                *string `json:"plan"`
	Advice              *string `json:"advice"`
	RecallDate          *string `json:"recallDate" db:"recall_date"`
}

func (details *ClinicalDetails) fields() []validation.FieldRules {
	return []validation.FieldRules{
		rule.Field(&details.ChiefComplaint, rule.Max(500)),
		rule.Field(&details.HistoryNotes, rule.Max(4000)),
		rule.Field(&details.OcularHistory, rule.Max(2000)),
		rule.Field(&details.MedicalHistory, rule.Max(2000)),
		rule.Field(&details.FamilyOcularHistory, rule.Max(2000)),
		rule.Field(&details.Medications, rule.Max(2000)),
		rule.Field(&details.Allergies, rule.Max(2000)),
		rule.Field(&details.VisualNeeds, rule.Max(2000)),
		rule.Field(&details.Assessment, rule.Max(4000)),
		rule.Field(&details.Plan, rule.Max(4000)),
		rule.Field(&details.Advice, rule.Max(4000)),
		rule.Field(&details.RecallDate, rule.Max(10)),
	}
}

func (details ClinicalDetails) values() db.Values {
	return db.Values{
		"chief_complaint": details.ChiefComplaint, "history_notes": details.HistoryNotes,
		"ocular_history": details.OcularHistory, "medical_history": details.MedicalHistory,
		"family_ocular_history": details.FamilyOcularHistory, "medications": details.Medications,
		"allergies": details.Allergies, "visual_needs": details.VisualNeeds, "assessment": details.Assessment,
		"plan": details.Plan, "advice": details.Advice, "recall_date": details.RecallDate,
	}
}

func (details ClinicalDetails) hasDetails() bool {
	return hasNotes(details.values())
}

func hasNotes(values db.Values) bool {
	for _, value := range values {
		if hasText(value.(*string)) {
			return true
		}
	}
	return false
}

func hasText(text *string) bool {
	return text != nil && strings.TrimSpace(*text) != ""
}

type ExamInput struct {
	Version int64  `json:"examVersion"`
	Intent  string `json:"intent"`
	ClinicalDetails
	Binocular BinocularVision `json:"binocular"`
	Ocular    []ocularInput   `json:"ocular"`
	Readings  []readingInput  `json:"readings"`
}

func (input *ExamInput) Rules() validation.Rules {
	return validation.For(input, append(input.ClinicalDetails.fields(),
		rule.Field(&input.Version, rule.Required, rule.Min(1)),
		rule.Field(&input.Intent, rule.Required, rule.In("draft", "finalize")),
		rule.Field(&input.Readings, rule.Max(8)),
		rule.Field(&input.Ocular, rule.Max(2)),
	)...)
}

func (input ExamInput) CheckDetails() validation.Errors {
	var invalid validation.Errors
	checkOcular(input.Ocular, &invalid)
	if input.RecallDate != nil {
		date, err := time.Parse(time.DateOnly, *input.RecallDate)
		if err != nil || date.Year() < 1 {
			invalid.Add("recallDate", "Enter a valid recall date.")
		}
	}
	seen := make(map[[2]string]bool)
	for index, reading := range input.Readings {
		key := [2]string{reading.Kind, reading.Eye}
		if seen[key] {
			invalid.Add("readings", "Each measurement type accepts only one entry per eye.")
			break
		}
		seen[key] = true
		if reading.NotMeasured && reading.hasMeasurements() {
			invalid.Add(fmt.Sprintf("readings.%d.notMeasured", index), "Clear the measurements before marking this eye as not measured.")
		}
		if reading.Kind == "unaided" && reading.hasRefraction() {
			invalid.Add("readings", "Unaided vision accepts acuity only, not refraction values.")
		}
	}
	return invalid
}

type Reading struct {
	Kind               string  `json:"kind"`
	Eye                string  `json:"eye"`
	NotMeasured        bool    `json:"notMeasured" db:"not_measured"`
	SphereHundredths   *int64  `json:"sphereHundredths" db:"sphere_hundredths"`
	CylinderHundredths *int64  `json:"cylinderHundredths" db:"cylinder_hundredths"`
	Axis               *int64  `json:"axis"`
	AddHundredths      *int64  `json:"addHundredths" db:"add_hundredths"`
	DistanceAcuity     *string `json:"distanceAcuity" db:"distance_acuity"`
	NearAcuity         *string `json:"nearAcuity" db:"near_acuity"`
}

type readingInput struct {
	Kind           string  `json:"kind"`
	Eye            string  `json:"eye"`
	NotMeasured    bool    `json:"notMeasured"`
	Sphere         *string `json:"sphere"`
	Cylinder       *string `json:"cylinder"`
	Axis           *int64  `json:"axis"`
	Add            *string `json:"add"`
	DistanceAcuity *string `json:"distanceAcuity"`
	NearAcuity     *string `json:"nearAcuity"`
}

func (reading *readingInput) Rules() validation.Rules {
	power := PowerRule()
	return validation.For(reading,
		rule.Field(&reading.Kind, rule.Required, rule.In("unaided", "previous", "auto", "subjective")),
		rule.Field(&reading.Eye, rule.Required, rule.In("right", "left")),
		rule.Field(&reading.Sphere, power),
		rule.Field(&reading.Cylinder, power),
		rule.Field(&reading.Axis, rule.Between(0, 180)),
		rule.Field(&reading.Add, power),
		rule.Field(&reading.DistanceAcuity, rule.Max(30)),
		rule.Field(&reading.NearAcuity, rule.Max(30)),
	)
}

func (reading readingInput) hasRefraction() bool {
	return reading.Sphere != nil || reading.Cylinder != nil || reading.Axis != nil || reading.Add != nil
}

func (reading readingInput) hasMeasurements() bool {
	return reading.hasRefraction() || reading.DistanceAcuity != nil || reading.NearAcuity != nil
}

func (reading readingInput) values(examID uuid.UUID) db.Values {
	return db.Values{
		"exam_id": examID, "kind": reading.Kind, "eye": reading.Eye, "not_measured": reading.NotMeasured,
		"sphere_hundredths": PowerHundredths(reading.Sphere), "cylinder_hundredths": PowerHundredths(reading.Cylinder),
		"axis": reading.Axis, "add_hundredths": PowerHundredths(reading.Add),
		"distance_acuity": reading.DistanceAcuity, "near_acuity": reading.NearAcuity,
	}
}

func PowerRule() rule.Check {
	return rule.Regex(`^[+-]?([0-9]{1,3}(\.[0-9]{1,2})?|\.[0-9]{1,2})$`)
}

func PowerHundredths(value *string) *int64 {
	if value == nil {
		return nil
	}
	power, _ := strconv.ParseFloat(*value, 64)
	scaled := int64(math.Round(power * 100))
	return &scaled
}
