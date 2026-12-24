package visits

import (
	"context"
	"database/sql"
	"errors"
	"time"
	"uuid"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/patients"
	"app/features/users"
)

var errVisitAlreadyLinked = errors.New("The active visit is already linked to a different appointment.")

func checkInBooking(request *web.Request) *web.Response {
	patient, err := model.FromRoute[patients.Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	appointmentID, err := clinic.PathID(request, "appointment")
	if err != nil {
		return web.Fail(err)
	}
	canConsult, err := auth.Can(request, users.ViewClinicalVisit)
	if err != nil {
		return web.Fail(err)
	}
	actor := users.CurrentUser(request).ID
	visitID, err := db.TransactionValueWithAttempts(request, 3, func(ctx context.Context) (uuid.UUID, error) {
		return linkBooking(ctx, patient.ID, appointmentID, actor)
	})
	if errors.Is(err, errVisitAlreadyLinked) {
		return web.Invalid("appointment", err.Error())
	}
	if errors.Is(err, sql.ErrNoRows) {
		return web.Abort(404)
	}
	if errors.Is(err, patients.ErrInactivePatient) {
		return web.Abort(409)
	}
	if err != nil {
		return web.Fail(err)
	}
	return checkInResponse(request, visitID, canConsult)
}

func linkBooking(ctx context.Context, patientID, appointmentID, actor uuid.UUID) (uuid.UUID, error) {
	booking := db.Table("patient_appointments").WhereEq("id", appointmentID).WhereEq("patient_id", patientID)
	now := patients.ClinicNow(ctx)
	count, err := booking.WhereEq("status", "scheduled").WhereRaw("substr(starts_at, 1, 10) = ?", now.Format(time.DateOnly)).
		Update(ctx, db.Values{"status": "checked_in", "resolved_by": actor, "resolved_at": now.UTC()})
	if err != nil {
		return uuid.UUID{}, err
	}
	if count == 0 {
		return booking.WhereEq("status", "checked_in").WhereNotNull("visit_id").Value[uuid.UUID](ctx, "visit_id")
	}
	visitID, err := openVisit(ctx, patientID, actor)
	if err != nil {
		return uuid.UUID{}, err
	}
	linked, err := db.Table("patient_appointments").WhereEq("visit_id", visitID).Exists(ctx)
	if err != nil {
		return uuid.UUID{}, err
	}
	if linked {
		return uuid.UUID{}, errVisitAlreadyLinked
	}
	_, err = booking.Update(ctx, db.Values{"visit_id": visitID})
	return visitID, err
}
