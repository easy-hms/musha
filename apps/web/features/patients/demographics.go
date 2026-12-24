package patients

import (
	"context"
	"errors"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/users"
)

const invalidBirthDate = "Enter a valid date of birth that is not in the future."

type Demographics struct {
	FirstName string  `json:"firstName"`
	LastName  string  `json:"lastName"`
	BirthDate string  `json:"birthDate"`
	Phone     *string `json:"phone"`
	Email     *string `json:"email"`
}

func (input *Demographics) fields() []validation.FieldRules {
	return []validation.FieldRules{
		rule.Field(&input.FirstName, rule.Required, rule.Max(100)),
		rule.Field(&input.LastName, rule.Required, rule.Max(100)),
		rule.Field(&input.BirthDate, rule.Required),
		rule.Field(&input.Phone, rule.Max(40)),
		rule.Field(&input.Email, rule.Email, rule.Max(254)),
	}
}

func (input Demographics) validBirthDate(ctx context.Context) bool {
	return validDate(input.BirthDate) && input.BirthDate <= ClinicNow(ctx).Format(time.DateOnly)
}

type demographicsUpdate struct {
	Demographics
	Version int64 `json:"version"`
}

func (input *demographicsUpdate) Rules() validation.Rules {
	return validation.For(input, append(input.Demographics.fields(), rule.Field(&input.Version, rule.Required, rule.Min(1)))...)
}

func edit(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	if patient.ArchivedAt != nil {
		return web.Abort(409)
	}
	return inertia.Render("features/patients/profile/edit/page", inertia.Props{
		"patient": patient, "phone": patient.Phone, "email": patient.Email,
		"version": patient.DemographicsVersion, "today": ClinicNow(request).Format(time.DateOnly),
	})
}

var errStaleDemographics = errors.New("patient demographics changed")

func update(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	if patient.ArchivedAt != nil {
		return web.Abort(409)
	}
	input, err := request.Validate[demographicsUpdate]()
	if err != nil {
		return web.Fail(err)
	}
	if !input.validBirthDate(request) {
		return web.Invalid("birthDate", invalidBirthDate)
	}
	if input.Version != patient.DemographicsVersion {
		return staleDemographics()
	}
	fields := input.changedFields(patient)
	if len(fields) == 0 {
		return web.RedirectRoute("patients.show", patient.ID)
	}
	actorID := users.CurrentUser(request).ID
	err = db.Transaction(request, func(ctx context.Context) error {
		now := time.Now().UTC()
		count, err := activePatients().WhereEq("id", patient.ID).
			WhereEq("demographics_version", input.Version).Update(ctx, db.Values{
			"first_name": input.FirstName, "last_name": input.LastName, "birth_date": input.BirthDate,
			"phone": input.Phone, "email": input.Email, "demographics_version": input.Version + 1, "updated_at": now,
		})
		if err != nil {
			return err
		}
		if count != 1 {
			return errStaleDemographics
		}
		return db.Table("patient_demographics_changes").Insert(ctx, db.Values{
			"id": uuid.NewV7(), "patient_id": patient.ID, "actor_id": actorID, "version": input.Version + 1,
			"fields": strings.Join(fields, ", "), "created_at": now,
		})
	})
	if errors.Is(err, errStaleDemographics) {
		return staleDemographics()
	}
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", "Patient details updated.")
	return web.RedirectRoute("patients.show", patient.ID)
}

func staleDemographics() *web.Response {
	return web.Invalid("version", "Someone else updated this record. Reload the latest details before trying again.")
}

func (input Demographics) changedFields(patient Patient) []string {
	var fields []string
	for _, field := range []struct{ name, before, after string }{
		{"First name", patient.FirstName, input.FirstName},
		{"Last name", patient.LastName, input.LastName},
		{"Date of birth", patient.BirthDate, input.BirthDate},
		{"Phone", optionalText(patient.Phone), optionalText(input.Phone)},
		{"Email", optionalText(patient.Email), optionalText(input.Email)},
	} {
		if field.before != field.after {
			fields = append(fields, field.name)
		}
	}
	return fields
}

func optionalText(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

type demographicsChange struct {
	Version   int64     `json:"version"`
	Actor     string    `json:"actor"`
	Fields    string    `json:"fields"`
	CreatedAt time.Time `json:"createdAt" db:"created_at"`
}

func recentDemographicsChanges(ctx context.Context, patientID uuid.UUID) ([]demographicsChange, error) {
	return db.Table("patient_demographics_changes").Join("users", "users.id", "=", "patient_demographics_changes.actor_id").
		Select("version", "fields", "patient_demographics_changes.created_at").SelectRaw("users.name AS actor").
		WhereEq("patient_id", patientID).OrderByDesc("version").Limit(5).Get[demographicsChange](ctx)
}
