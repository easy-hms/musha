package visits_test

import (
	"context"
	"fmt"
	"testing"
	"time"

	"go.laravel.com/db"

	"app/features/users"
	"app/features/visits"
	"app/tests"
)

func TestExamHealthValidatesAndFinalizesWithTheSameRevision(t *testing.T) {
	client := tests.New(t)
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	staff := client.ActingAs(&clinician)
	visitID := insertExamFixture(t, client.Context(), "visits", db.Values{"stage": visits.Consulting})
	examID := insertExamFixture(t, client.Context(), "optometry_exams", db.Values{"visit_id": visitID})
	page := fmt.Sprintf("/visits/%d", visitID)
	action := page + "/exam"
	vision := map[string]any{"coverDistance": "Synthetic distance cover result", "nearPoint": "8 cm break / 12 cm recovery"}
	findings := []map[string]any{
		{"eye": "right", "anterior": "Synthetic anterior finding", "iop": "17.25", "iopMethod": "Applanation", "iopTime": "09:40"},
		{"eye": "left", "notExamined": true},
	}
	form := map[string]any{"intent": "draft", "examVersion": 1, "binocular": vision, "ocular": findings}
	staff.PostJSON(action, form).AssertRedirect(page)
	staff.Get(page).AssertOK().AssertProp("exam.binocular.nearPoint", "8 cm break / 12 cm recovery").
		AssertPropCount("exam.ocular", 2).AssertProp("exam.version", 2)
	client.AssertDatabaseHas("optometry_ocular_findings", db.Values{
		"exam_id": examID, "eye": "right", "iop_hundredths": 1725, "iop_method": "Applanation", "iop_time": "09:40",
	})
	client.AssertDatabaseHas("optometry_ocular_findings", db.Values{"exam_id": examID, "eye": "left", "not_examined": true, "iop_hundredths": nil})
	staff.PostJSON(action, form).AssertUnprocessable().AssertInvalid("examVersion")

	form["examVersion"] = 2
	form["intent"] = "finalize"
	form["ocular"] = []map[string]any{{"eye": "right", "iopMethod": "Applanation", "iopTime": "25:40"}}
	staff.PostJSON(action, form).AssertUnprocessable().AssertInvalid("ocular.0.iop", "ocular.0.iopTime")
	form["ocular"] = []map[string]any{{"eye": "left", "notExamined": true, "retina": "Synthetic finding"}}
	staff.PostJSON(action, form).AssertUnprocessable().AssertInvalid("ocular.0.notExamined")
	form["ocular"] = []map[string]any{{"eye": "right", "iop": "-1"}}
	staff.PostJSON(action, form).AssertUnprocessable().AssertInvalid("ocular.0.iop")
	form["ocular"] = []map[string]any{{"eye": "left"}, {"eye": "left"}}
	staff.PostJSON(action, form).AssertUnprocessable().AssertInvalid("ocular")
	form["ocular"] = findings
	if _, err := db.Exec(client.Context(), `CREATE TRIGGER reject_ocular BEFORE INSERT ON optometry_ocular_findings
		BEGIN SELECT RAISE(ABORT, 'ocular unavailable'); END`); err != nil {
		t.Fatal(err)
	}
	vision["coverDistance"] = "Updated synthetic result"
	staff.PostJSON(action, form).AssertStatus(500)
	client.AssertDatabaseCount("optometry_ocular_findings", 2)
	client.AssertDatabaseHas("optometry_exams", db.Values{
		"id": examID, "version": 2, "finalized_at": nil, "binocular_cover_distance": "Synthetic distance cover result",
	})
	if _, err := db.Exec(client.Context(), "DROP TRIGGER reject_ocular"); err != nil {
		t.Fatal(err)
	}
	staff.PostJSON(action, form).AssertRedirect(page)
	staff.Get(page).AssertOK().AssertProp("canEditExam", false).AssertProp("canComplete", true).
		AssertProp("exam.binocular.coverDistance", "Updated synthetic result")
	form["examVersion"] = 3
	form["ocular"] = nil
	staff.PostJSON(action, form).AssertUnprocessable().AssertInvalid("examVersion")
	client.AssertDatabaseCount("optometry_ocular_findings", 2)
}

func TestPreviousExamIncludesOnlyEarlierFinalizedMeasurementsForThePatient(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	reception := client.Create(users.Factory)
	patientID := insertExamFixture(t, ctx, "patients", db.Values{"first_name": "Demo", "last_name": "Patient", "birth_date": "1970-01-01"})
	otherID := insertExamFixture(t, ctx, "patients", db.Values{"first_name": "Other", "last_name": "Patient", "birth_date": "1970-01-01"})
	makeFinalized := func(patientID int64) (int64, int64) {
		visitID := insertExamFixture(t, ctx, "visits", db.Values{"stage": visits.ConsultationCompleted, "patient_id": patientID})
		examID := insertExamFixture(t, ctx, "optometry_exams", db.Values{"visit_id": visitID, "finalized_at": time.Now().UTC()})
		return visitID, examID
	}
	makeFinalized(patientID)
	previousID, examID := makeFinalized(patientID)
	insertExamFixture(t, ctx, "optometry_exam_readings", db.Values{"exam_id": examID, "eye": "right", "kind": "subjective", "sphere_hundredths": 0})
	insertExamFixture(t, ctx, "optometry_exam_readings", db.Values{"exam_id": examID, "eye": "right", "kind": "auto", "sphere_hundredths": 125})
	insertExamFixture(t, ctx, "optometry_ocular_findings", db.Values{"exam_id": examID, "eye": "right", "iop_hundredths": 1550, "retina": "Private historical notes"})
	makeFinalized(otherID)
	draftID := insertExamFixture(t, ctx, "visits", db.Values{"stage": visits.ConsultationCompleted, "patient_id": patientID})
	insertExamFixture(t, ctx, "optometry_exams", db.Values{"visit_id": draftID})
	currentID := insertExamFixture(t, ctx, "visits", db.Values{"stage": visits.Consulting, "patient_id": patientID})
	insertExamFixture(t, ctx, "optometry_exams", db.Values{"visit_id": currentID})
	makeFinalized(patientID)
	page := fmt.Sprintf("/visits/%d", currentID)
	client.ActingAs(&clinician).Get(page).AssertOK().AssertProp("previousExam.visitId", previousID).
		AssertPropCount("previousExam.readings", 1).AssertProp("previousExam.readings.0.sphereHundredths", 0).
		AssertProp("previousExam.pressures.0.iopHundredths", 1550).AssertPropMissing("previousExam.pressures.0.retina").
		AssertPropCount("exam.readings", 0).AssertPropCount("exam.ocular", 0)
	client.ActingAs(&reception).Get(page).AssertForbidden()
}

func insertExamFixture(t *testing.T, ctx context.Context, table string, values db.Values) int64 {
	t.Helper()
	identifier, err := db.Table(table).InsertGetID(ctx, values)
	if err != nil {
		t.Fatal(err)
	}
	return identifier
}
