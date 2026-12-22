package visits_test

import (
	"fmt"
	"testing"

	"go.laravel.com/db"

	"app/features/users"
	"app/features/visits"
	"app/tests"
)

func TestStructuredExamSavesOneAtomicRevisionAndPreservesLegacyNotes(t *testing.T) {
	client := tests.New(t)
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	staff := client.ActingAs(&clinician)
	visitID, err := db.Table("visits").InsertGetID(client.Context(), db.Values{"stage": visits.Consulting})
	if err != nil {
		t.Fatal(err)
	}
	examID, err := db.Table("optometry_exams").InsertGetID(client.Context(), db.Values{
		"visit_id": visitID, "history": "Original history", "findings": "Original findings",
	})
	if err != nil {
		t.Fatal(err)
	}
	page := fmt.Sprintf("/visits/%d", visitID)
	action := page + "/exam"
	readings := []map[string]any{
		{"kind": "subjective", "eye": "right", "sphere": "+0.00", "cylinder": "-.75", "axis": "180", "distanceAcuity": "6/6"},
		{"kind": "subjective", "eye": "left", "notMeasured": true},
		{"kind": "unaided", "eye": "right", "distanceAcuity": "6/9"},
		{"kind": "previous", "eye": "left", "sphere": nil, "axis": nil},
	}
	draft := map[string]any{
		"intent": "draft", "examVersion": 1, "chiefComplaint": "Synthetic complaint", "recallDate": "2028-02-29",
		"readings": readings,
	}
	staff.PostJSON(action, draft).AssertRedirect(page)
	client.AssertDatabaseCount("optometry_exam_readings", 3)
	client.AssertDatabaseHas("optometry_exam_readings", db.Values{
		"exam_id": examID, "kind": "subjective", "eye": "right", "sphere_hundredths": 0,
		"cylinder_hundredths": -75, "axis": 180, "near_acuity": nil,
	})
	client.AssertDatabaseHas("optometry_exam_readings", db.Values{
		"exam_id": examID, "kind": "subjective", "eye": "left", "not_measured": true, "sphere_hundredths": nil,
	})
	staff.Get(page).AssertOK().AssertProp("exam.chiefComplaint", "Synthetic complaint").
		AssertProp("exam.history", "Original history").AssertProp("exam.findings", "Original findings").
		AssertProp("exam.version", 2).AssertProp("exam.recallDate", "2028-02-29").AssertPropCount("exam.readings", 3)

	staff.PostJSON(action, draft).AssertUnprocessable().AssertInvalid("examVersion")
	draft["examVersion"] = 2
	draft["intent"] = "finalize"
	draft["assessment"] = "Example assessment"
	if _, err := db.Exec(client.Context(), `CREATE TRIGGER reject_reading BEFORE INSERT ON optometry_exam_readings
		BEGIN SELECT RAISE(ABORT, 'reading unavailable'); END`); err != nil {
		t.Fatal(err)
	}
	staff.PostJSON(action, draft).AssertStatus(500)
	client.AssertDatabaseCount("optometry_exam_readings", 3)
	client.AssertDatabaseHas("optometry_exams", db.Values{"id": examID, "version": 2, "assessment": nil, "finalized_at": nil})
	if _, err := db.Exec(client.Context(), "DROP TRIGGER reject_reading"); err != nil {
		t.Fatal(err)
	}
	draft["readings"] = readings[:2]
	staff.PostJSON(action, draft).AssertRedirect(page)
	client.AssertDatabaseCount("optometry_exam_readings", 2)
	staff.Get(page).AssertOK().AssertProp("canEditExam", false).AssertProp("canComplete", true).
		AssertProp("exam.assessment", "Example assessment").AssertProp("exam.findings", "Original findings")
	draft["examVersion"] = 3
	draft["readings"] = nil
	staff.PostJSON(action, draft).AssertUnprocessable().AssertInvalid("examVersion")
	client.AssertDatabaseCount("optometry_exam_readings", 2)
}

func TestFinalizingExamRequiresAClinicalEntry(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	staff := client.ActingAs(&clinician)
	visitID := insertExamFixture(t, ctx, "visits", db.Values{"stage": visits.Consulting})
	examID := insertExamFixture(t, ctx, "optometry_exams", db.Values{"visit_id": visitID, "history": "  "})
	page := fmt.Sprintf("/visits/%d", visitID)
	input := map[string]any{
		"examVersion": 1, "intent": "draft", "assessment": "  ",
		"readings": []map[string]any{{"kind": "subjective", "eye": "left", "notMeasured": true}},
		"ocular":   []map[string]any{{"eye": "right", "notExamined": true}},
	}
	staff.PostJSON(page+"/exam", input).AssertRedirect(page)
	input["examVersion"], input["intent"] = 2, "finalize"
	staff.PostJSON(page+"/exam", input).AssertUnprocessable().AssertInvalid("review")
	client.AssertDatabaseHas("optometry_exams", db.Values{"id": examID, "version": 2, "finalized_at": nil})
	input["readings"] = []map[string]any{{"kind": "subjective", "eye": "right", "sphere": "0"}}
	staff.PostJSON(page+"/exam", input).AssertRedirect(page)
	staff.Get(page).AssertOK().AssertProp("canComplete", true).AssertProp("exam.readings.0.sphereHundredths", 0)
}

func TestStructuredExamRejectsConflictingOrInvalidData(t *testing.T) {
	client := tests.New(t)
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	staff := client.ActingAs(&clinician)
	visitID, err := db.Table("visits").InsertGetID(client.Context(), db.Values{"stage": visits.Consulting})
	if err != nil {
		t.Fatal(err)
	}
	if err := db.Table("optometry_exams").Insert(client.Context(), db.Values{"visit_id": visitID}); err != nil {
		t.Fatal(err)
	}
	action := fmt.Sprintf("/visits/%d/exam", visitID)
	draft := map[string]any{"intent": "draft", "examVersion": 1}
	draft["readings"] = []map[string]any{{"kind": "subjective", "eye": "right", "sphere": "NaN", "axis": "181"}}
	staff.PostJSON(action, draft).AssertUnprocessable().AssertInvalid("readings.0.sphere", "readings.0.axis")
	draft["readings"] = []map[string]any{{"kind": "unaided", "eye": "right", "sphere": "0.00"}}
	staff.PostJSON(action, draft).AssertUnprocessable().AssertInvalid("readings")
	draft["readings"] = []map[string]any{{"kind": "subjective", "eye": "left", "notMeasured": true, "axis": 0}}
	staff.PostJSON(action, draft).AssertUnprocessable().AssertInvalid("readings.0.notMeasured")
	draft["readings"] = []map[string]any{
		{"kind": "subjective", "eye": "left", "sphere": "-0.25"}, {"kind": "subjective", "eye": "left", "sphere": "-0.75"},
	}
	staff.PostJSON(action, draft).AssertUnprocessable().AssertInvalid("readings")
	draft["readings"] = nil
	draft["recallDate"] = "2027-02-29"
	staff.PostJSON(action, draft).AssertUnprocessable().AssertInvalid("recallDate")
	client.AssertDatabaseEmpty("optometry_exam_readings")
	client.AssertDatabaseHas("optometry_exams", db.Values{"visit_id": visitID, "version": 1, "recall_date": nil})
}
