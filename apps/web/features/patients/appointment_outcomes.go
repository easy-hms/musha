package patients

import (
	"context"
	"database/sql"
	"errors"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/users"
)

func appointmentRescheduleForm(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	appointmentID, err := clinic.PathID(request, "appointment")
	if err != nil {
		return web.Fail(err)
	}
	startsAt, err := appointments(patient.ID).WhereEq("id", appointmentID).WhereEq("status", "scheduled").Value[string](request, "starts_at")
	if err != nil {
		return bookingFailure(err)
	}
	return renderBooking(request, patient, inertia.Props{"appointmentId": appointmentID, "originalStartsAt": startsAt})
}

func appointmentReschedule(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	appointmentID, err := clinic.PathID(request, "appointment")
	if err != nil {
		return web.Fail(err)
	}
	form, err := request.Validate[appointmentForm]()
	if err != nil {
		return web.Fail(err)
	}
	if !validAppointmentTime(request, form.StartsAt) {
		return web.Invalid("startsAt", "Enter a valid new appointment time that is not in the past.")
	}
	actor := users.CurrentUser(request).ID
	err = db.TransactionWithAttempts(request, 3, func(ctx context.Context) error {
		now := ClinicNow(ctx).UTC()
		count, err := scheduledAppointment(patient.ID, appointmentID).Where("starts_at", "<>", form.StartsAt).
			Update(ctx, appointmentOutcome("rescheduled", actor, now))
		if err != nil {
			return err
		}
		if count == 0 {
			return sql.ErrNoRows
		}
		return db.Table("patient_appointments").Insert(ctx, db.Values{
			"id": uuid.NewV7(), "patient_id": patient.ID, "starts_at": form.StartsAt, "scheduled_by": actor,
			"created_at": now, "replaces_id": appointmentID,
		})
	})
	if err != nil {
		return bookingFailure(err)
	}
	inertia.Flash(request, "notice", "Appointment rescheduled. The original booking remains in history.")
	return web.RedirectRoute("patients.appointments.index", patient.ID)
}

func appointmentNoShow(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	appointmentID, err := clinic.PathID(request, "appointment")
	if err != nil {
		return web.Fail(err)
	}
	now := ClinicNow(request)
	count, err := scheduledAppointment(patient.ID, appointmentID).Where("starts_at", "<", now.Format(clinicMinuteLayout)).
		Update(request, appointmentOutcome("no_show", users.CurrentUser(request).ID, now.UTC()))
	if err != nil {
		return web.Fail(err)
	}
	if count == 0 {
		return web.Abort(404)
	}
	inertia.Flash(request, "notice", "No-show recorded.")
	return web.RedirectRoute("patients.appointments.index", patient.ID)
}

func scheduledAppointment(patientID, appointmentID uuid.UUID) *db.Query {
	return db.Table("patient_appointments").WhereEq("patient_id", patientID).WhereEq("id", appointmentID).WhereEq("status", "scheduled")
}

func appointmentOutcome(status string, actor uuid.UUID, now time.Time) db.Values {
	return db.Values{"status": status, "resolved_by": actor, "resolved_at": now}
}

func bookingFailure(err error) *web.Response {
	if errors.Is(err, sql.ErrNoRows) {
		return web.Abort(404)
	}
	return web.Fail(err)
}
