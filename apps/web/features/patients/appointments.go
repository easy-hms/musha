package patients

import (
	"context"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/users"
)

const clinicMinuteLayout = "2006-01-02T15:04"

type appointmentForm struct {
	StartsAt string `json:"startsAt"`
}

func (form *appointmentForm) Rules() validation.Rules {
	return validation.For(form, rule.Field(&form.StartsAt, rule.Required, rule.Max(16)))
}

func clinicMinute(ctx context.Context) string {
	return ClinicNow(ctx).Format(clinicMinuteLayout)
}

func appointmentCreate(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	if patient.ArchivedAt != nil {
		return web.Abort(409)
	}
	return renderBooking(request, patient, inertia.Props{})
}

func renderBooking(ctx context.Context, patient Patient, props inertia.Props) *web.Response {
	now := ClinicNow(ctx)
	props["patient"] = patient
	props["clinicNow"] = now.Format(clinicMinuteLayout)
	props["clinicTimezone"] = now.Location().String()
	return inertia.Render("features/patients/profile/schedule/page", props)
}

func validAppointmentTime(ctx context.Context, value string) bool {
	now := ClinicNow(ctx)
	startsAt, err := time.ParseInLocation(clinicMinuteLayout, value, now.Location())
	return err == nil && startsAt.Format(clinicMinuteLayout) == value && value >= now.Format(clinicMinuteLayout)
}

func appointmentStore(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	form, err := request.Validate[appointmentForm]()
	if err != nil {
		return web.Fail(err)
	}
	if !validAppointmentTime(request, form.StartsAt) {
		return web.Invalid("startsAt", "Enter a valid appointment date and time that is not in the past.")
	}
	actor := users.CurrentUser(request).ID
	err = activePatientWrite(request, patient.ID, func(ctx context.Context) error {
		return db.Table("patient_appointments").Insert(ctx, db.Values{
			"id": uuid.NewV7(), "patient_id": patient.ID, "starts_at": form.StartsAt, "scheduled_by": actor, "created_at": ClinicNow(ctx).UTC(),
		})
	})
	if err != nil {
		return patientWriteFailure(err)
	}
	inertia.Flash(request, "notice", "Appointment scheduled.")
	return web.RedirectRoute("patients.show", patient.ID)
}

func appointmentCancel(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	appointmentID, err := clinic.PathID(request, "appointment")
	if err != nil {
		return web.Fail(err)
	}
	now := ClinicNow(request)
	count, err := db.Table("patient_appointments").WhereEq("patient_id", patient.ID).WhereEq("id", appointmentID).
		WhereEq("status", "scheduled").Where("starts_at", ">=", now.Format(clinicMinuteLayout)).Update(request, db.Values{
		"status": "cancelled", "cancelled_by": users.CurrentUser(request).ID, "cancelled_at": now.UTC(),
	})
	if err != nil {
		return web.Fail(err)
	}
	if count == 0 {
		return web.Abort(404)
	}
	inertia.Flash(request, "notice", "Appointment cancelled.")
	return web.Back()
}
