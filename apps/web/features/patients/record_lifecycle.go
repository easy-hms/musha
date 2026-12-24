package patients

import (
	"context"
	"database/sql"
	"errors"
	"strconv"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/routing"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/users"
)

var ErrInactivePatient = errors.New("This patient record is archived or merged. Open the active record to make changes.")

func EnsureActive(ctx context.Context, patientID uuid.UUID) error {
	active, err := activePatients().WhereEq("id", patientID).Exists(ctx)
	if err == nil && !active {
		return ErrInactivePatient
	}
	return err
}

func activePatients() *db.Query {
	return db.Table("patients").WhereNull("archived_at").WhereNull("merged_into_id")
}

func activePatientWrite(ctx context.Context, patientID uuid.UUID, write func(context.Context) error) error {
	return db.TransactionWithAttempts(ctx, 3, func(ctx context.Context) error {
		if err := EnsureActive(ctx, patientID); err != nil {
			return err
		}
		return write(ctx)
	})
}

func patientWriteFailure(err error) *web.Response {
	if errors.Is(err, ErrInactivePatient) {
		return web.Abort(409)
	}
	return web.Fail(err)
}

type recordEvent struct {
	ID        uuid.UUID  `json:"id"`
	PatientID uuid.UUID  `json:"patientId" db:"patient_id"`
	TargetID  *uuid.UUID `json:"targetId" db:"target_id"`
	Number    int64      `json:"patientNumber" db:"patient_number"`
	Target    *int64     `json:"targetNumber" db:"target_number"`
	Kind      string     `json:"kind"`
	Reason    string     `json:"reason"`
	Actor     string     `json:"actor"`
	CreatedAt time.Time  `json:"createdAt" db:"created_at"`
}

func registerMaintenance(staff *routing.Router) {
	editors := staff.Middleware(users.Require(editPatient))
	clinicians := staff.Middleware(users.Require(users.ViewClinicalVisit))
	editors.Get("/patients/{patient}/maintenance", maintenance).Name("patients.maintenance")
	editors.Post("/patients/{patient}/record-state", storeRecordState).Name("patients.record-state.store")
	clinicians.Get("/patients/{patient}/merge", findMergeTarget).Name("patients.merge.find")
	clinicians.Get("/patients/{patient}/merge/{target}", mergePreview).Name("patients.merge.preview")
	clinicians.Post("/patients/{patient}/merge/{target}", mergePatient).Name("patients.merge.store")
}

func maintenance(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	canMerge, err := auth.Can(request, users.ViewClinicalVisit)
	if err != nil {
		return web.Fail(err)
	}
	events, err := db.Table("patient_record_events AS event").Join("users", "users.id", "=", "event.actor_id").
		WhereRaw("(event.patient_id = ? OR event.target_id = ?)", patient.ID, patient.ID).Select("event.*").SelectRaw("users.name AS actor").
		SelectRaw("(SELECT number FROM patients WHERE patients.id = event.patient_id) AS patient_number").
		SelectRaw("(SELECT number FROM patients WHERE patients.id = event.target_id) AS target_number").
		OrderByDesc("event.id").Get[recordEvent](request)
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/patients/profile/maintenance/page", inertia.Props{"patient": patient, "events": events, "canMerge": canMerge})
}

type recordStateInput struct {
	Action string `json:"action"`
	Reason string `json:"reason"`
}

func (input *recordStateInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Action, rule.Required, rule.In("archive", "restore")),
		rule.Field(&input.Reason, rule.Required, rule.Max(500)))
}

var errRecordState = errors.New("The record is no longer eligible for this change. Resolve open visits and scheduled bookings before archiving. Merged records cannot be restored.")

func storeRecordState(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	input, err := request.Validate[recordStateInput]()
	if err != nil {
		return web.Fail(err)
	}
	input.Reason = strings.TrimSpace(input.Reason)
	if input.Reason == "" {
		return web.Invalid("reason", "Enter a reason.")
	}
	actor := users.CurrentUser(request).ID
	err = db.TransactionWithAttempts(request, 3, func(ctx context.Context) error {
		query := db.Table("patients").WhereEq("id", patient.ID).WhereNull("merged_into_id")
		var archivedAt *time.Time
		now := time.Now().UTC()
		if input.Action == "archive" {
			archivedAt = &now
			query = query.WhereNull("archived_at").WhereNotExists(patientOpenVisits(patient.ID)).
				WhereNotExists(db.Table("patient_appointments").WhereEq("patient_id", patient.ID).WhereEq("status", "scheduled"))
		} else {
			query = query.WhereNotNull("archived_at")
		}
		count, err := query.Update(ctx, db.Values{"archived_at": archivedAt})
		if err != nil {
			return err
		}
		if count != 1 {
			return errRecordState
		}
		return db.Table("patient_record_events").Insert(ctx, db.Values{
			"id": uuid.NewV7(), "patient_id": patient.ID, "actor_id": actor, "kind": input.Action, "reason": input.Reason, "created_at": now,
		})
	})
	if errors.Is(err, errRecordState) {
		return web.Invalid("recordState", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", "Patient record status updated.")
	return web.RedirectRoute("patients.maintenance", patient.ID)
}

func patientOpenVisits(patientID uuid.UUID) *db.Query {
	return db.Table("visits").WhereEq("patient_id", patientID).WhereEq("stage", "consulting")
}

func findMergeTarget(request *web.Request) *web.Response {
	source, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	var input struct {
		Number string `json:"number"`
	}
	if err := request.QueryInto(&input); err != nil {
		return web.Fail(err)
	}
	number, err := strconv.ParseInt(strings.TrimSpace(input.Number), 10, 64)
	if err != nil || number < 1 {
		return web.Invalid("merge", "Enter a positive patient number.")
	}
	target, err := activePatients().WhereEq("number", number).Value[uuid.UUID](request, "id")
	if errors.Is(err, sql.ErrNoRows) {
		return web.Invalid("merge", "No active patient has that number.")
	}
	if err != nil {
		return web.Fail(err)
	}
	return web.RedirectRoute("patients.merge.preview", "patient", source.ID, "target", target)
}

func mergePair(request *web.Request) (Patient, Patient, *web.Response) {
	source, err := model.FromRoute[Patient](request)
	if err != nil {
		return source, Patient{}, web.Fail(err)
	}
	targetID, err := clinic.PathID(request, "target")
	if err != nil {
		return source, Patient{}, web.Fail(err)
	}
	target, err := activePatients().WhereEq("id", targetID).First[Patient](request)
	if err != nil {
		return source, target, bookingFailure(err)
	}
	if source.ID == target.ID || source.ArchivedAt != nil || source.MergedIntoID != nil || source.BirthDate != target.BirthDate {
		return source, target, web.Invalid("merge", "Choose a different active record with the same date of birth.")
	}
	return source, target, nil
}

func mergePreview(request *web.Request) *web.Response {
	source, target, failure := mergePair(request)
	if failure != nil {
		return failure
	}
	return inertia.Render("features/patients/profile/maintenance/merge/page", inertia.Props{
		"patient": source, "target": target, "sourceVersion": source.DemographicsVersion, "targetVersion": target.DemographicsVersion,
		"sourcePhone": source.Phone, "targetPhone": target.Phone, "sourceEmail": source.Email, "targetEmail": target.Email,
	})
}

type mergeInput struct {
	SourceVersion int64  `json:"sourceVersion"`
	TargetVersion int64  `json:"targetVersion"`
	Reason        string `json:"reason"`
}

func (input *mergeInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.SourceVersion, rule.Required, rule.Min(1)),
		rule.Field(&input.TargetVersion, rule.Required, rule.Min(1)), rule.Field(&input.Reason, rule.Required, rule.Max(500)))
}

var errMergeUnavailable = errors.New("One of the records changed, or both have open visits. Review the records and resolve duplicate open visits before merging.")

func mergePatient(request *web.Request) *web.Response {
	source, target, failure := mergePair(request)
	if failure != nil {
		return failure
	}
	input, err := request.Validate[mergeInput]()
	if err != nil {
		return web.Fail(err)
	}
	input.Reason = strings.TrimSpace(input.Reason)
	if input.Reason == "" {
		return web.Invalid("reason", "Enter why these records are duplicates.")
	}
	actor := users.CurrentUser(request).ID
	err = db.TransactionWithAttempts(request, 3, func(ctx context.Context) error {
		return mergeRecords(ctx, source.ID, target.ID, actor, input)
	})
	if errors.Is(err, errMergeUnavailable) {
		return web.Invalid("merge", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", "Duplicate merged. The retained patient record is shown below.")
	return web.RedirectRoute("patients.show", target.ID)
}

func mergeRecords(ctx context.Context, source, target, actor uuid.UUID, input mergeInput) error {
	now := time.Now().UTC()
	count, err := activePatients().WhereEq("id", source).WhereEq("demographics_version", input.SourceVersion).
		Update(ctx, db.Values{"archived_at": now, "merged_into_id": target})
	if err != nil {
		return err
	}
	if count != 1 {
		return errMergeUnavailable
	}
	_, err = activePatients().WhereEq("id", target).WhereEq("demographics_version", input.TargetVersion).
		WhereRaw("birth_date = (SELECT birth_date FROM patients WHERE id = ?)", source).First[Patient](ctx)
	if errors.Is(err, sql.ErrNoRows) {
		return errMergeUnavailable
	}
	if err != nil {
		return err
	}
	open, err := db.Table("visits").WhereRaw("patient_id IN (?, ?)", source, target).WhereEq("stage", "consulting").Count(ctx)
	if err != nil {
		return err
	}
	if open > 1 {
		return errMergeUnavailable
	}
	eventID := uuid.NewV7()
	err = db.Table("patient_record_events").Insert(ctx, db.Values{
		"id": eventID, "patient_id": source, "target_id": target, "actor_id": actor, "kind": "merge", "reason": input.Reason, "created_at": now,
	})
	if err != nil {
		return err
	}
	for _, table := range []string{"visits", "patient_appointments", "patient_coverages", "patient_referrals"} {
		rows := db.Table(table).WhereEq("patient_id", source)
		moved, err := rows.Pluck[uuid.UUID](ctx, "id")
		if err != nil {
			return err
		}
		for _, record := range moved {
			if err := db.Table("patient_merge_items").Insert(ctx, db.Values{
				"id": uuid.NewV7(), "event_id": eventID, "record_type": table, "record_id": record,
			}); err != nil {
				return err
			}
		}
		if _, err := rows.Update(ctx, db.Values{"patient_id": target}); err != nil {
			return err
		}
	}
	return nil
}
