package patients

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"
	"uuid"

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

func registerIntakeMaintenance(staff *routing.Router) {
	editors := staff.Middleware(users.Require(editPatient))
	clinical := staff.Middleware(users.Require(viewReferralReason))
	editors.Get("/patients/{patient}/coverages/{entry}/correction", coverageCorrectionForm).Name("patients.coverages.correction-form")
	editors.Post("/patients/{patient}/coverages/{entry}/correction", storeCoverageCorrection).Name("patients.coverages.correction")
	clinical.Get("/patients/{patient}/referrals/{entry}/correction", referralCorrectionForm).Name("patients.referrals.correction-form")
	clinical.Post("/patients/{patient}/referrals/{entry}/correction", storeReferralCorrection).Name("patients.referrals.correction")
	clinical.Post("/patients/{patient}/referrals/{entry}/documents", storeReferralDocument).
		Limits(web.Limits{Uploads: maxReferralDocumentSize + (64 << 10)}).Name("patients.referral-documents.store")
	clinical.Get("/patients/{patient}/referrals/{entry}/documents/{document}", downloadReferralDocument).Name("patients.referral-documents.show")
}

func intakeEntry(request *web.Request) (Patient, uuid.UUID, *web.Response) {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return patient, uuid.UUID{}, web.Fail(err)
	}
	entry, err := clinic.PathID(request, "entry")
	if err != nil {
		return patient, uuid.UUID{}, web.Fail(err)
	}
	return patient, entry, nil
}

func intakeRecords(table string, patientID uuid.UUID) *db.Query {
	return db.Table(table).WhereEq(table+".patient_id", patientID)
}

func successor(table string) *db.Query {
	return db.Table(table+" as successor").WhereColumn("successor.supersedes_id", "=", table+".id")
}

func coverageCorrectionForm(request *web.Request) *web.Response {
	patient, entry, failure := intakeEntry(request)
	if failure != nil {
		return failure
	}
	if patient.ArchivedAt != nil {
		return web.Abort(409)
	}
	saved, err := intakeRecords("patient_coverages", patient.ID).WhereEq("id", entry).
		WhereNotExists(successor("patient_coverages")).Select("patient_coverages.*").
		SelectRaw("0 AS superseded").First[coverageRecord](request)
	if err != nil {
		return bookingFailure(err)
	}
	return renderCorrection(request, patient, inertia.Props{"coverage": saved})
}

func referralCorrectionForm(request *web.Request) *web.Response {
	patient, entry, failure := intakeEntry(request)
	if failure != nil {
		return failure
	}
	if patient.ArchivedAt != nil {
		return web.Abort(409)
	}
	saved, err := intakeRecords("patient_referrals", patient.ID).WhereEq("id", entry).
		WhereNotExists(successor("patient_referrals")).Select("patient_referrals.*").
		SelectRaw("0 AS superseded").SelectRaw("(SELECT number FROM visits WHERE visits.id = patient_referrals.visit_id) AS visit_number").First[referralRecord](request)
	if err != nil {
		return bookingFailure(err)
	}
	return renderCorrection(request, patient, inertia.Props{"referral": saved})
}

func renderCorrection(request *web.Request, patient Patient, props inertia.Props) *web.Response {
	props["patient"] = patient
	props["today"] = ClinicNow(request).Format(time.DateOnly)
	return inertia.Render("features/patients/profile/maintenance/correction/page", props)
}

type coverageCorrection struct {
	CoverageInput
	Reason string `json:"correctionReason"`
}

func (input *coverageCorrection) Rules() validation.Rules {
	return validation.For(input, append(input.CoverageInput.fields(), rule.Field(&input.Reason, rule.Required, rule.Max(500)))...)
}

type referralCorrection struct {
	ReferralInput
	Reason string `json:"correctionReason"`
}

func (input *referralCorrection) Rules() validation.Rules {
	return validation.For(input, append(input.ReferralInput.fields(), rule.Field(&input.Reason, rule.Required, rule.Max(500)))...)
}

func storeCoverageCorrection(request *web.Request) *web.Response {
	patient, entry, failure := intakeEntry(request)
	if failure != nil {
		return failure
	}
	input, err := request.Validate[coverageCorrection]()
	if err != nil {
		return web.Fail(err)
	}
	if invalid := input.CoverageInput.validate(true); len(invalid) != 0 {
		return web.InvalidErrors(invalid)
	}
	return saveIntakeCorrection(request, patient.ID, entry, "patient_coverages", input.Reason,
		input.CoverageInput.values(patient.ID, users.CurrentUser(request).ID))
}

func storeReferralCorrection(request *web.Request) *web.Response {
	patient, entry, failure := intakeEntry(request)
	if failure != nil {
		return failure
	}
	input, err := request.Validate[referralCorrection]()
	if err != nil {
		return web.Fail(err)
	}
	if invalid := input.ReferralInput.validate(request, true); len(invalid) != 0 {
		return web.InvalidErrors(invalid)
	}
	return saveIntakeCorrection(request, patient.ID, entry, "patient_referrals", input.Reason,
		input.ReferralInput.values(patient.ID, users.CurrentUser(request).ID, nil))
}

var errEntrySuperseded = errors.New("This entry already has a correction. Open the latest entry to make another change.")

func saveIntakeCorrection(request *web.Request, patientID, entry uuid.UUID, table, reason string, values db.Values) *web.Response {
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return web.Invalid("correctionReason", "Enter a reason for this correction.")
	}
	values["id"], values["supersedes_id"], values["correction_reason"] = uuid.NewV7(), entry, reason
	err := activePatientWrite(request, patientID, func(ctx context.Context) error {
		original := intakeRecords(table, patientID).WhereEq("id", entry)
		if table == "patient_referrals" {
			saved, err := original.Select("visit_id").First[referralRecord](ctx)
			if err != nil {
				return err
			}
			values["visit_id"] = saved.VisitID
		} else if _, err := original.Value[uuid.UUID](ctx, "id"); err != nil {
			return err
		}
		count, err := db.Table(table).InsertOrIgnore(ctx, values)
		if err == nil && count != 1 {
			return errEntrySuperseded
		}
		return err
	})
	if errors.Is(err, sql.ErrNoRows) {
		return web.Abort(404)
	}
	if errors.Is(err, errEntrySuperseded) {
		return web.Invalid("correctionReason", err.Error())
	}
	if err != nil {
		return patientWriteFailure(err)
	}
	inertia.Flash(request, "notice", "Correction recorded. The original entry remains in history.")
	return web.RedirectRoute("patients.show", patientID)
}
