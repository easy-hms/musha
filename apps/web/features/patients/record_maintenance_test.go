package patients_test

import (
	"bytes"
	"fmt"
	"mime/multipart"
	"testing"
	"time"
	"uuid"

	"go.laravel.com/db"

	"app/features/users"
	"app/tests"
)

func TestPatientIntakeCorrectionsAndPrivateDocumentScope(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	staff := client.Create(users.Factory)
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	reception := client.ActingAs(&staff)
	clinical := client.ActingAs(&clinician)
	patient := dashboardPatient(t, ctx, "Example")
	other := dashboardPatient(t, ctx, "Different")
	profile := fmt.Sprintf("/patients/%s", patient)
	now := time.Now().UTC()
	coverage := insertDashboardRow(t, ctx, "patient_coverages", db.Values{
		"patient_id": patient, "provider": "Original insurer", "member_id": "001", "relationship": "self", "recorded_by": staff.ID, "created_at": now,
	})
	referral := insertDashboardRow(t, ctx, "patient_referrals", db.Values{
		"patient_id": patient, "source": "clinician", "referrer": "Example practice", "reason": "Original private reason", "recorded_by": clinician.ID, "created_at": now,
	})
	coveragePath := fmt.Sprintf("%s/coverages/%s/correction", profile, coverage)
	reception.Get(coveragePath).AssertOK().AssertProp("coverage.memberId", "001")
	coverageInput := map[string]string{"insuranceProvider": "Original insurer", "insuranceMemberId": "002", "insuranceRelationship": "self", "correctionReason": "Correct member number"}
	reception.PostJSON(coveragePath, coverageInput).AssertRedirect(profile)
	reception.PostJSON(coveragePath, coverageInput).AssertUnprocessable().AssertInvalid("correctionReason")
	referralPath := fmt.Sprintf("%s/referrals/%s", profile, referral)
	reception.Get(referralPath + "/correction").AssertForbidden()
	clinical.Get(referralPath+"/correction").AssertOK().AssertProp("referral.reason", "Original private reason")
	referralInput := map[string]string{"referralSource": "clinician", "referralReferrer": "Corrected practice", "referralReason": "Correct private reason", "correctionReason": "Clarified source"}
	clinical.PostJSON(referralPath+"/correction", referralInput).AssertRedirect(profile)
	reception.Get(profile).AssertOK().AssertProp("coverages.1.superseded", true).
		AssertProp("referrals.0.referrer", "Corrected practice").AssertPropMissing("referrals.0.reason").AssertPropMissing("referrals.0.correctionReason")
	clinical.Get(profile).AssertOK().AssertProp("referrals.0.reason", "Correct private reason").
		AssertProp("referrals.0.correctionReason", "Clarified source").AssertProp("referrals.1.superseded", true)
	invalidType, invalidFile := referralUpload(t, "unsupported.pdf", "not a PDF")
	clinical.From(profile).PostBody(referralPath+"/documents", invalidType, invalidFile).AssertRedirectBackWithErrors("document")
	validType, validFile := referralUpload(t, "referral.pdf", "%PDF-1.4\nsynthetic document")
	reception.PostBody(referralPath+"/documents", validType, validFile).AssertForbidden()
	clinical.PostBody(referralPath+"/documents", validType, validFile).AssertRedirect(profile)
	document, err := db.Table("referral_documents").Value[uuid.UUID](ctx, "id")
	if err != nil {
		t.Fatal(err)
	}
	download := fmt.Sprintf("%s/documents/%s", referralPath, document)
	reception.Get(download).AssertForbidden()
	clinical.Get(fmt.Sprintf("/patients/%s/referrals/%s/documents/%s", other, referral, document)).AssertNotFound()
	clinical.Get(download).AssertOK().AssertHeaderContains("Cache-Control", "no-store").
		AssertHeaderContains("Content-Disposition", "attachment").AssertSee("synthetic document")
	clinical.Get(profile).AssertOK().AssertProp("documents.0.name", "referral.pdf").AssertPropMissing("documents.0.content")
	reception.Get(profile).AssertOK().AssertPropCount("documents", 0)
}

func TestArchiveRestoreAndMergePreservePatientProvenance(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	staff := client.Create(users.Factory)
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	reception := client.ActingAs(&staff)
	clinical := client.ActingAs(&clinician)
	source := dashboardPatient(t, ctx, "Duplicate")
	target := dashboardPatient(t, ctx, "Retained")
	profile := fmt.Sprintf("/patients/%s", source)
	state := profile + "/record-state"
	archive := map[string]string{"action": "archive", "reason": "Documented reason"}
	reception.PostJSON(state, archive).AssertRedirect(profile + "/maintenance")
	reception.Post(profile+"/check-in", nil).AssertStatus(409)
	reception.PostJSON(profile+"/appointments", map[string]string{"startsAt": time.Now().AddDate(0, 0, 1).Format("2006-01-02T15:04")}).AssertStatus(409)
	reception.PostJSON("/patients/query", map[string]any{"status": "archived", "page": 1, "size": 10, "sort": "number"}).AssertOK()
	reception.Get("/patients").AssertOK().AssertProp("directory.rowCount", 1)
	archive["action"] = "restore"
	reception.PostJSON(state, archive).AssertRedirect(profile + "/maintenance")
	reception.Get(profile+"/maintenance").AssertOK().AssertPropCount("events", 2)
	visit := insertDashboardRow(t, ctx, "visits", db.Values{"patient_id": source, "stage": "consulting"})
	competing := insertDashboardRow(t, ctx, "visits", db.Values{"patient_id": target, "stage": "consulting"})
	booking := insertDashboardRow(t, ctx, "patient_appointments", db.Values{
		"patient_id": source, "starts_at": "2028-01-01T14:00", "scheduled_by": staff.ID, "created_at": time.Now().UTC(),
	})
	merge := fmt.Sprintf("%s/merge/%s", profile, target)
	reception.Get(merge).AssertForbidden()
	clinical.Get(fmt.Sprintf("%s/merge?number=%d", profile, tests.Number(t, ctx, "patients", target))).AssertRedirect(merge)
	clinical.Get(profile + "/merge?number=0").AssertInvalid("merge")
	clinical.Get(profile + "/merge?number=999999").AssertInvalid("merge")
	clinical.Get(merge).AssertOK().AssertProp("patient.id", source).AssertProp("target.id", target)
	input := map[string]any{"sourceVersion": 1, "targetVersion": 1, "reason": "Confirmed same patient"}
	clinical.PostJSON(merge, input).AssertUnprocessable().AssertInvalid("merge")
	client.AssertDatabaseHas("patients", db.Values{"id": source, "archived_at": nil})
	client.AssertDatabaseEmpty("patient_merge_items")
	if _, err := db.Table("visits").WhereEq("id", competing).Update(ctx, db.Values{"stage": "consultation_completed"}); err != nil {
		t.Fatal(err)
	}
	clinical.PostJSON(merge, input).AssertRedirect(fmt.Sprintf("/patients/%s", target))
	client.AssertDatabaseHas("visits", db.Values{"id": visit, "patient_id": target})
	client.AssertDatabaseHas("patient_appointments", db.Values{"id": booking, "patient_id": target})
	client.AssertDatabaseHas("patient_merge_items", db.Values{"record_type": "patient_appointments", "record_id": booking})
	clinical.Get(profile).AssertOK().AssertProp("patient.mergedIntoId", target).
		AssertProp("mergedIntoNumber", tests.Number(t, ctx, "patients", target))
	clinical.PostJSON(state, archive).AssertUnprocessable().AssertInvalid("recordState")
}

func referralUpload(t *testing.T, filename, content string) (string, []byte) {
	t.Helper()
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("document", filename)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write([]byte(content)); err != nil {
		t.Fatal(err)
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	return writer.FormDataContentType(), body.Bytes()
}
