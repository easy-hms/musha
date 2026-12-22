package visits_test

import (
	"fmt"
	"testing"
	"time"

	"go.laravel.com/db"

	"app/features/users"
	"app/features/visits"
	"app/tests"
)

func TestVisitQueueCombinesFiltersAndPagesAcrossTheWholeQueue(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	reception := client.Create(users.Factory)
	staff := client.ActingAs(&reception)
	client.Get("/visits").AssertRedirect("/login")
	client.PostJSON("/visits/query", nil).AssertUnauthorized()
	patientID := insertExamFixture(t, ctx, "patients", db.Values{
		"first_name": "Charlie", "last_name": "Fenwick", "birth_date": "2000-01-01",
	})
	otherID := insertExamFixture(t, ctx, "patients", db.Values{
		"first_name": "Dana", "last_name": "Other", "birth_date": "2000-01-01",
	})
	checkedIn := time.Date(2026, time.November, 3, 15, 20, 0, 0, time.Local)
	day := checkedIn.Format(time.DateOnly)
	active := insertExamFixture(t, ctx, "visits", db.Values{
		"patient_id": patientID, "stage": visits.Consulting, "checked_in_at": checkedIn.UTC(),
	})
	var sameDay []int64
	for offset := range 13 {
		sameDay = append(sameDay, insertExamFixture(t, ctx, "visits", db.Values{
			"patient_id": patientID, "stage": visits.ConsultationCompleted, "checked_in_at": checkedIn.Add(time.Duration(offset) * time.Minute).UTC(),
		}))
	}
	insertExamFixture(t, ctx, "visits", db.Values{"patient_id": patientID, "stage": visits.ConsultationCompleted, "checked_in_at": checkedIn.AddDate(0, 0, -1).UTC()})
	insertExamFixture(t, ctx, "visits", db.Values{"patient_id": otherID, "stage": visits.ConsultationCompleted, "checked_in_at": checkedIn.UTC()})
	legacy := insertExamFixture(t, ctx, "visits", db.Values{"stage": visits.ConsultationCompleted})
	insertExamFixture(t, ctx, "optometry_exams", db.Values{"visit_id": active, "chief_complaint": "Restricted clinical note"})

	staff.Get("/visits").AssertOK().AssertInertia("features/visits/queue/page").
		AssertProp("canConsult", false).AssertProp("summary.consulting", 1).AssertProp("summary.completed", 16).
		AssertProp("queue.rowCount", 17).AssertPropCount("queue.rows", 10)
	staff.Get(fmt.Sprintf("/visits/%d", active)).AssertForbidden()
	query := map[string]any{
		"page": 2, "size": 10, "sort": "checkedIn", "desc": false, "stage": visits.ConsultationCompleted,
		"patientName": "fEnWiCk Charlie", "from": day, "to": day,
	}
	staff.PostJSON("/visits/query", query).AssertOK().AssertJSONPath("rowCount", 13).
		AssertJSONCount("rows", 3).AssertJSONPath("rows.0.id", sameDay[10]).
		AssertJSONPath("rows.0.checkedIn", "2026-11-03T15:30").AssertJSONMissingPath("rows.0.chiefComplaint")
	query["page"], query["desc"] = 1, true
	staff.PostJSON("/visits/query", query).AssertOK().AssertJSONPath("rows.0.id", sameDay[12])
	query["stage"], query["visitId"] = visits.Consulting, fmt.Sprint(active)
	staff.PostJSON("/visits/query", query).AssertOK().AssertJSONPath("rowCount", 1).
		AssertJSONPath("rows.0.id", active).AssertJSONPath("rows.0.patientId", patientID)
	query["stage"], query["visitId"] = "all", fmt.Sprint(legacy)
	delete(query, "patientName")
	delete(query, "from")
	delete(query, "to")
	staff.PostJSON("/visits/query", query).AssertOK().AssertJSONPath("rows.0.id", legacy).
		AssertJSONPath("rows.0.patientId", nil).AssertJSONPath("rows.0.checkedIn", nil)
	query["visitId"] = "9223372036854775809"
	staff.PostJSON("/visits/query", query).AssertUnprocessable().AssertInvalid("visitId")
	delete(query, "visitId")
	query["from"], query["to"] = "2026-11-04", day
	staff.PostJSON("/visits/query", query).AssertUnprocessable().AssertInvalid("to")
	query["sort"] = "unrecognized"
	staff.PostJSON("/visits/query", query).AssertUnprocessable().AssertInvalid("sort")
}
