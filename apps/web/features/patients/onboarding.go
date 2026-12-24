package patients

import (
	"context"
	"time"
	"uuid"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/users"
)

type checkInPatient func(context.Context, uuid.UUID, uuid.UUID) (uuid.UUID, error)

type registration struct {
	Demographics
	Intent *string `json:"intent"`
	CoverageInput
	ReferralInput
}

func (form *registration) Rules() validation.Rules {
	fields := append(form.Demographics.fields(), rule.Field(&form.Intent, rule.In("register", "check_in")))
	fields = append(fields, form.CoverageInput.fields()...)
	fields = append(fields, form.ReferralInput.fields()...)
	return validation.For(form, fields...)
}

func store(checkIn checkInPatient) web.Handler {
	return func(request *web.Request) *web.Response {
		form, err := request.Validate[registration]()
		if err != nil {
			return web.Fail(err)
		}
		if !form.validBirthDate(request) {
			return web.Invalid("birthDate", invalidBirthDate)
		}
		if invalid := append(form.CoverageInput.validate(false), form.ReferralInput.validate(request, false)...); len(invalid) > 0 {
			return web.InvalidErrors(invalid)
		}

		user := users.CurrentUser(request)
		canViewVisit, err := auth.Can(request, users.ViewClinicalVisit)
		if err != nil {
			return web.Fail(err)
		}
		var patientID, visitID uuid.UUID
		shouldCheckIn := form.Intent != nil && *form.Intent == "check_in"
		if err := db.Transaction(request, func(ctx context.Context) error {
			now := time.Now().UTC()
			patientID = uuid.NewV7()
			err := db.Table("patients").Insert(ctx, db.Values{
				"id": patientID, "number": clinic.NextNumber("patients"), "first_name": form.FirstName, "last_name": form.LastName, "birth_date": form.BirthDate,
				"phone": form.Phone, "email": form.Email, "created_at": now, "updated_at": now,
			})
			if err != nil {
				return err
			}
			if form.CoverageInput.hasData() {
				if err := form.CoverageInput.insert(ctx, patientID, user.ID); err != nil {
					return err
				}
			}
			var referralVisitID *uuid.UUID
			if shouldCheckIn {
				visitID, err = checkIn(ctx, patientID, user.ID)
				if err != nil {
					return err
				}
				referralVisitID = &visitID
			}
			if form.ReferralInput.hasData() {
				return form.ReferralInput.insert(ctx, patientID, user.ID, referralVisitID)
			}
			return nil
		}); err != nil {
			return web.Fail(err)
		}
		if shouldCheckIn {
			inertia.Flash(request, "notice", "Patient registered and checked in.")
			if canViewVisit {
				return web.RedirectRoute("visits.show", visitID)
			}
			return web.RedirectRoute("dashboard")
		}
		inertia.Flash(request, "notice", "Patient registered. You can now check them in.")
		return web.RedirectRoute("patients.show", patientID)
	}
}

type matchQuery struct {
	FirstName string  `json:"firstName"`
	LastName  string  `json:"lastName"`
	BirthDate *string `json:"birthDate"`
}

func (query *matchQuery) Rules() validation.Rules {
	return validation.For(query,
		rule.Field(&query.FirstName, rule.Required, rule.Max(100)),
		rule.Field(&query.LastName, rule.Required, rule.Max(100)),
		rule.Field(&query.BirthDate, rule.Max(10)),
	)
}

func findMatches(request *web.Request) *web.Response {
	query, err := request.Validate[matchQuery]()
	if err != nil {
		return web.Fail(err)
	}
	possible := activePatients().Select("id", "number", "first_name", "last_name", "birth_date").
		WhereRaw("first_name = ? COLLATE NOCASE AND last_name = ? COLLATE NOCASE", query.FirstName, query.LastName)
	if query.BirthDate != nil {
		possible = possible.OrderByRaw("CASE WHEN birth_date = ? THEN 0 ELSE 1 END", *query.BirthDate)
	}
	matches, err := possible.OrderByDesc("id").Limit(5).Get[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	if matches == nil {
		matches = []Patient{}
	}
	return web.JSON(matches)
}
