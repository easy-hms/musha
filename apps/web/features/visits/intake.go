package visits

import (
	"context"
	"database/sql"
	"errors"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/features/optometry"
	"app/features/patients"
	"app/features/users"
)

func checkIn(request *web.Request) *web.Response {
	patient, err := model.FromRoute[patients.Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	user := users.CurrentUser(request)
	canConsult, err := auth.Can(request, users.ViewClinicalVisit)
	if err != nil {
		return web.Fail(err)
	}
	visitID, err := CheckInPatient(request, patient.ID, user.ID)
	if errors.Is(err, patients.ErrInactivePatient) {
		return web.Abort(409)
	}
	if err != nil {
		return web.Fail(err)
	}
	return checkInResponse(request, visitID, canConsult)
}

func checkInResponse(request *web.Request, visitID int64, canConsult bool) *web.Response {
	if canConsult {
		return web.RedirectRoute("visits.show", visitID)
	}
	inertia.Flash(request, "notice", "The patient is in the visit queue.")
	return web.RedirectRoute("dashboard")
}

func CheckInPatient(ctx context.Context, patientID, actorID int64) (int64, error) {
	return db.TransactionValueWithAttempts(ctx, 3, func(ctx context.Context) (int64, error) {
		return openVisit(ctx, patientID, actorID)
	})
}

func openVisit(ctx context.Context, patientID, actorID int64) (int64, error) {
	if err := patients.EnsureActive(ctx, patientID); err != nil {
		return 0, err
	}
	var active Visit
	err := db.Table("visits").WhereEq("patient_id", patientID).WhereEq("stage", Consulting).FirstInto(ctx, &active)
	if err == nil {
		return active.ID, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return 0, err
	}
	visitID, err := db.Table("visits").InsertGetID(ctx, db.Values{
		"patient_id": patientID, "stage": Consulting, "checked_in_by": actorID, "checked_in_at": patients.ClinicNow(ctx).UTC(),
	})
	if err != nil {
		return 0, err
	}
	return visitID, optometry.OpenDraft(ctx, visitID)
}
