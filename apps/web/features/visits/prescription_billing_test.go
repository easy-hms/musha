package visits_test

import (
	"fmt"
	"testing"
	"time"
	"uuid"

	"go.laravel.com/db"

	"app/features/users"
	"app/features/visits"
	"app/tests"
)

func TestPrescriptionPrefillsOnlyFinalizedSubjectiveValuesAndLocksOnIssue(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	reception := client.Create(users.Factory)
	patientID := insertExamFixture(t, ctx, "patients", db.Values{"first_name": "Demo", "last_name": "Patient", "birth_date": "1970-01-01"})
	visitID := insertExamFixture(t, ctx, "visits", db.Values{"stage": visits.Consulting, "patient_id": patientID})
	examID := insertExamFixture(t, ctx, "optometry_exams", db.Values{"visit_id": visitID})
	path := fmt.Sprintf("/visits/%s/prescription", visitID)
	workspace := fmt.Sprintf("/visits/%s/dispensing-billing", visitID)
	staff := client.ActingAs(&clinician)
	staff.Get(path).AssertStatus(409)
	staff.Get(workspace).AssertOK().AssertProp("prescriptionAvailable", false)
	client.ActingAs(&reception).Get(path).AssertForbidden()
	client.ActingAs(&reception).PostJSON(path, nil).AssertForbidden()
	if _, err := db.Table("optometry_exams").WhereEq("id", examID).Update(ctx, db.Values{"finalized_at": time.Now().UTC()}); err != nil {
		t.Fatal(err)
	}
	staff.Get(workspace).AssertOK().AssertProp("prescriptionAvailable", true)
	client.ActingAs(&reception).Get(workspace).AssertOK().AssertProp("canConsult", false).AssertProp("prescriptionAvailable", false)
	insertExamFixture(t, ctx, "optometry_exam_readings", db.Values{"exam_id": examID, "kind": "subjective", "eye": "right", "sphere_hundredths": 0})
	insertExamFixture(t, ctx, "optometry_exam_readings", db.Values{"exam_id": examID, "kind": "auto", "eye": "left", "sphere_hundredths": 150})
	insertExamFixture(t, ctx, "optometry_exam_readings", db.Values{"exam_id": examID, "kind": "subjective", "eye": "left", "not_measured": true})
	staff.Get(path).AssertOK().AssertProp("prescription", nil).AssertPropCount("eyes", 1).AssertProp("eyes.0.sphereHundredths", 0)
	client.AssertDatabaseEmpty("prescriptions")
	input := map[string]any{"version": 0, "intent": "draft", "right": map[string]string{"sphere": "-0.25"}}
	staff.PostJSON(path, input).AssertRedirect(path)
	prescriptionID, err := db.Table("prescriptions").Value[uuid.UUID](ctx, "id")
	if err != nil {
		t.Fatal(err)
	}
	printPath := fmt.Sprintf("%s/%s/print", path, prescriptionID)
	client.Get(printPath).AssertRedirect("/login")
	client.ActingAs(&reception).Get(printPath).AssertForbidden()
	staff.Get(printPath).AssertStatus(404)
	staff.Get(path).AssertOK().AssertProp("prescription.version", 1).AssertProp("eyes.0.sphereHundredths", -25)
	staff.PostJSON(path, input).AssertUnprocessable().AssertInvalid("version")
	input["version"], input["intent"] = 1, "issue"
	input["right"] = map[string]string{"sphere": "-0.25", "cylinder": "-0.75"}
	staff.PostJSON(path, input).AssertUnprocessable().AssertInvalid("right.axis")
	input["right"] = map[string]string{"sphere": "-0.25", "cylinder": "-0.75", "axis": "180"}
	staff.PostJSON(path, input).AssertRedirect(path)
	staff.Get(path).AssertOK().AssertProp("prescription.issuedBy", clinician.Name).AssertProp("prescription.version", 2).
		AssertProp("eyes.0.axis", 180)
	staff.Get(printPath).AssertOK().AssertInertia("ui/clinical-document").AssertHeader("Cache-Control", "no-store").
		AssertProp("kind", "prescription").AssertProp("patientName", "Demo Patient").AssertProp("issuer", clinician.Name).
		AssertProp("eyes.0.axis", 180).AssertProp("superseded", false).AssertPropMissing("exam")
	client.AssertDatabaseHas("prescriptions", db.Values{"exam_id": examID, "issued_by": clinician.ID})
	input["version"], input["intent"] = 2, "draft"
	staff.PostJSON(path, input).AssertUnprocessable().AssertInvalid("version")
	client.AssertDatabaseHas("optometry_exam_readings", db.Values{"exam_id": examID, "kind": "subjective", "eye": "right", "sphere_hundredths": 0})
}

func TestConsultationBillingRecordsCashOnceAndRejectsOverpayment(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	reception := client.Create(users.Factory)
	patientID := insertExamFixture(t, ctx, "patients", db.Values{"first_name": "Demo", "last_name": "Patient", "birth_date": "1970-01-01"})
	visitID := insertExamFixture(t, ctx, "visits", db.Values{"stage": visits.Consulting, "patient_id": patientID})
	path := fmt.Sprintf("/visits/%s/invoice", visitID)
	workspace := fmt.Sprintf("/visits/%s/dispensing-billing?section=invoice", visitID)
	client.Get(path).AssertRedirect("/login")
	staff := client.ActingAs(&reception)
	staff.Get(workspace).AssertOK().AssertProp("invoice", nil).AssertProp("canConsult", false).AssertPropMissing("exam")
	first := map[string]string{"amount": "10.10", "submissionKey": "AAAAAAAAAAAAAAAAAAAAAAAAAA"}
	staff.PostJSON(path+"/payments", first).AssertStatus(409)
	staff.PostJSON(path, map[string]string{"amount": "80.25", "currency": "EUR"}).AssertRedirect(path)
	staff.PostJSON(path, map[string]string{"amount": "99.99", "currency": "USD"}).AssertRedirect(path)
	staff.Get(workspace).AssertOK().AssertProp("invoice.totalMinor", 8025).AssertProp("invoice.currency", "EUR").
		AssertPropCount("lines", 1).AssertProp("lines.0.amountMinor", 8025)
	for range 2 {
		staff.PostJSON(path+"/payments", first).AssertRedirect(path)
	}
	first["amount"] = "10.11"
	staff.PostJSON(path+"/payments", first).AssertUnprocessable().AssertInvalid("amount")
	second := map[string]string{"amount": "70.16", "submissionKey": "BBBBBBBBBBBBBBBBBBBBBBBBBB"}
	staff.PostJSON(path+"/payments", second).AssertUnprocessable().AssertInvalid("amount")
	client.AssertDatabaseCount("visit_payments", 1)
	staff.Get(workspace).AssertOK().AssertProp("invoice.paidMinor", 1010).AssertProp("payments.0.recordedBy", reception.Name)
	second["amount"] = "70.15"
	staff.PostJSON(path+"/payments", second).AssertRedirect(path)
	staff.Get(workspace).AssertOK().AssertProp("invoice.paidMinor", 8025).AssertPropCount("payments", 2)
	staff.Get(fmt.Sprintf("/visits/%s", visitID)).AssertForbidden()
}
