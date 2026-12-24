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

func TestClinicalFollowUpIsSignedAndDoesNotChangeFinalizedExam(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	reception := client.Create(users.Factory)
	patient := insertExamFixture(t, ctx, "patients", db.Values{"first_name": "Demo", "last_name": "Patient", "birth_date": "1970-01-01"})
	visit := insertExamFixture(t, ctx, "visits", db.Values{"patient_id": patient, "stage": visits.ConsultationCompleted})
	exam := insertExamFixture(t, ctx, "optometry_exams", db.Values{"visit_id": visit, "assessment": "Original assessment"})
	path := fmt.Sprintf("/visits/%s", visit)
	amendment := map[string]string{"section": "assessment", "correction": "Corrected assessment", "reason": "Clarifying a transcription error"}
	referral := map[string]string{"recipient": "Example practice", "urgency": "routine", "reason": "Synthetic referral reason"}
	staff := client.ActingAs(&reception)
	staff.PostJSON(path+"/exam/amendments", amendment).AssertForbidden()
	staff.PostJSON(path+"/outgoing-referrals", referral).AssertForbidden()
	signedIn := client.ActingAs(&clinician)
	signedIn.PostJSON(path+"/exam/amendments", amendment).AssertStatus(409)
	if _, err := db.Table("optometry_exams").WhereEq("id", exam).Update(ctx, db.Values{"finalized_at": time.Now().UTC()}); err != nil {
		t.Fatal(err)
	}
	signedIn.PostJSON(path+"/exam/amendments", amendment).AssertRedirect(path)
	signedIn.PostJSON(path+"/outgoing-referrals", referral).AssertRedirect(path)
	signedIn.Get(path).AssertOK().AssertProp("exam.assessment", "Original assessment").
		AssertProp("followUp.amendments.0.correction", "Corrected assessment").AssertProp("followUp.amendments.0.signer", clinician.Name).
		AssertProp("followUp.referrals.0.recipient", "Example practice").AssertProp("followUp.referrals.0.signer", clinician.Name)
	client.AssertDatabaseHas("outgoing_referrals", db.Values{"exam_id": exam, "issued_by": clinician.ID})
	referralID, err := db.Table("outgoing_referrals").Value[uuid.UUID](ctx, "id")
	if err != nil {
		t.Fatal(err)
	}
	letter := fmt.Sprintf("%s/outgoing-referrals/%s/letter", path, referralID)
	staff.Get(letter).AssertForbidden()
	signedIn.Get(letter).AssertOK().AssertHeaderContains("Content-Disposition", "attachment").AssertSee("Patient: Demo Patient").
		AssertSee(fmt.Sprintf("Clinical referral #%d", tests.Number(t, client.Context(), "outgoing_referrals", referralID))).
		AssertHeaderContains("Content-Disposition", fmt.Sprintf("referral-%d.txt", tests.Number(t, client.Context(), "outgoing_referrals", referralID)))
	printPath := fmt.Sprintf("%s/outgoing-referrals/%s/print", path, referralID)
	client.Get(printPath).AssertRedirect("/login")
	staff.Get(printPath).AssertForbidden()
	signedIn.Get(printPath).AssertOK().AssertInertia("ui/clinical-document").AssertHeader("Cache-Control", "no-store").
		AssertProp("kind", "referral").AssertProp("patientName", "Demo Patient").AssertProp("issuer", clinician.Name)
}

func TestPrescriptionReplacementAndUnchangedReissueKeepIssuedHistory(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	staff := client.Create(users.Factory)
	signedIn := client.ActingAs(&clinician)
	patient := insertExamFixture(t, ctx, "patients", db.Values{"first_name": "Demo", "last_name": "Patient", "birth_date": "1970-01-01"})
	visit := insertExamFixture(t, ctx, "visits", db.Values{"patient_id": patient, "stage": visits.ConsultationCompleted})
	exam := insertExamFixture(t, ctx, "optometry_exams", db.Values{"visit_id": visit, "finalized_at": time.Now().UTC()})
	path := fmt.Sprintf("/visits/%s/prescription", visit)
	signedIn.PostJSON(path, map[string]any{"intent": "issue", "version": 0, "right": map[string]string{"sphere": "-0.25"}}).AssertRedirect(path)
	original, err := db.Table("prescriptions").Value[uuid.UUID](ctx, "id")
	if err != nil {
		t.Fatal(err)
	}
	edit := map[string]any{"intent": "replace", "version": 1, "supersedesId": original, "revisionReason": "Corrected optical power", "right": map[string]string{"sphere": "-0.25"}}
	signedIn.PostJSON(path, edit).AssertUnprocessable().AssertInvalid("review")
	edit["right"] = map[string]string{"sphere": "-0.50"}
	client.ActingAs(&staff).PostJSON(path, edit).AssertForbidden()
	signedIn.PostJSON(path, edit).AssertRedirect(path)
	signedIn.PostJSON(path, edit).AssertUnprocessable().AssertInvalid("version")
	signedIn.Get(path).AssertOK().AssertProp("prescription.supersedesId", original).
		AssertProp("eyes.0.sphereHundredths", -50).AssertProp("history.0.eyes.0.sphereHundredths", -25)
	replacement, err := db.Table("prescriptions").WhereEq("supersedes_id", original).Value[uuid.UUID](ctx, "id")
	if err != nil {
		t.Fatal(err)
	}
	edit["intent"], edit["supersedesId"], edit["revisionReason"] = "reissue", replacement, "Lost printed copy"
	edit["right"] = map[string]string{"sphere": "-1.00"}
	signedIn.PostJSON(path, edit).AssertRedirect(path)
	signedIn.Get(path).AssertOK().AssertProp("prescription.revisionKind", "reissue").AssertProp("eyes.0.sphereHundredths", -50).
		AssertProp("history.0.revisionReason", "Corrected optical power").AssertPropCount("history", 2)
	client.AssertDatabaseHas("prescriptions", db.Values{"id": original, "exam_id": exam, "supersedes_id": nil})
	client.AssertDatabaseCount("prescription_eyes", 3)
}
