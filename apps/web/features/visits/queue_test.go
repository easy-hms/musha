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
	var sameDay []uuid.UUID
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
	staff.Get(fmt.Sprintf("/visits/%s", active)).AssertForbidden()
	query := map[string]any{
		"page": 2, "size": 10, "sort": "checkedIn", "desc": false, "stage": visits.ConsultationCompleted,
		"patientName": "fEnWiCk Charlie", "from": day, "to": day,
	}
	staff.PostJSON("/visits/query", query).AssertOK().AssertJSONPath("rowCount", 13).
		AssertJSONCount("rows", 3).AssertJSONPath("rows.0.id", sameDay[10]).
		AssertJSONPath("rows.0.checkedIn", "2026-11-03T15:30").AssertJSONMissingPath("rows.0.chiefComplaint")
	query["page"], query["desc"] = 1, true
	staff.PostJSON("/visits/query", query).AssertOK().AssertJSONPath("rows.0.id", sameDay[12])
	query["stage"], query["visitNumber"] = visits.Consulting, fmt.Sprint(tests.Number(t, ctx, "visits", active))
	staff.PostJSON("/visits/query", query).AssertOK().AssertJSONPath("rowCount", 1).
		AssertJSONPath("rows.0.id", active).AssertJSONPath("rows.0.patientId", patientID).
		AssertJSONPath("rows.0.patientNumber", tests.Number(t, ctx, "patients", patientID))
	query["stage"], query["visitNumber"] = "all", fmt.Sprint(tests.Number(t, ctx, "visits", legacy))
	delete(query, "patientName")
	delete(query, "from")
	delete(query, "to")
	staff.PostJSON("/visits/query", query).AssertOK().AssertJSONPath("rows.0.id", legacy).
		AssertJSONPath("rows.0.patientId", nil).AssertJSONPath("rows.0.checkedIn", nil)
	query["visitNumber"] = "9223372036854775809"
	staff.PostJSON("/visits/query", query).AssertUnprocessable().AssertInvalid("visitNumber")
	delete(query, "visitNumber")
	query["from"], query["to"] = "2026-11-04", day
	staff.PostJSON("/visits/query", query).AssertUnprocessable().AssertInvalid("to")
	query["sort"] = "unrecognized"
	staff.PostJSON("/visits/query", query).AssertUnprocessable().AssertInvalid("sort")
}

// A clinic in Kiritimati (UTC+14) is a day ahead of almost any development or CI host.
func TestClinicDaysFollowTheStoredTimezoneNotTheHost(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	kiritimati, err := time.LoadLocation("Pacific/Kiritimati")
	if err != nil {
		t.Fatal(err)
	}
	checkedIn := time.Date(2026, time.November, 3, 15, 20, 0, 0, time.UTC)
	if checkedIn.In(time.Local).Format(time.DateOnly) == checkedIn.In(kiritimati).Format(time.DateOnly) {
		t.Skip("the host shares Kiritimati's calendar day")
	}
	client.Command("clinic:timezone Pacific/Kiritimati").AssertSuccessful()
	client.TravelTo(checkedIn)
	reception := client.Create(users.Factory)
	staff := client.ActingAs(&reception)
	patientID := insertExamFixture(t, ctx, "patients", db.Values{
		"first_name": "Kiri", "last_name": "Timati", "birth_date": "2000-01-01",
	})
	visit := insertExamFixture(t, ctx, "visits", db.Values{
		"patient_id": patientID, "stage": visits.Consulting, "checked_in_at": checkedIn,
	})
	query := map[string]any{"page": 1, "size": 10, "sort": "checkedIn", "desc": false, "stage": "all", "from": "2026-11-04", "to": "2026-11-04"}
	staff.PostJSON("/visits/query", query).AssertOK().AssertJSONPath("rowCount", 1).
		AssertJSONPath("rows.0.id", visit).AssertJSONPath("rows.0.checkedIn", "2026-11-04T05:20")
	query["from"], query["to"] = "2026-11-03", "2026-11-03"
	staff.PostJSON("/visits/query", query).AssertOK().AssertJSONPath("rowCount", 0)
	staff.Get("/patients/new").AssertOK().AssertProp("today", "2026-11-04").AssertProp("clinicTimezone", "Pacific/Kiritimati")
	staff.Get(fmt.Sprintf("/patients/%s/visits", patientID)).AssertOK().AssertProp("rows.0.startsAt", "2026-11-04T05:20")

	appointments := fmt.Sprintf("/patients/%s/appointments", patientID)
	staff.PostJSON(appointments, map[string]string{"startsAt": "2026-11-04T05:00"}).AssertUnprocessable().AssertInvalid("startsAt")
	staff.PostJSON(appointments, map[string]string{"startsAt": "2026-11-04T06:00"}).AssertRedirect(fmt.Sprintf("/patients/%s", patientID))
	staff.Get("/appointments").AssertOK().AssertProp("today", "2026-11-04").
		AssertPropCount("rows", 1).AssertProp("rows.0.startsAt", "2026-11-04T06:00")

	manager := client.Create(users.Factory, func(user *users.User) { user.Role = users.Admin })
	invoice := insertExamFixture(t, ctx, "visit_invoices", db.Values{
		"visit_id": visit, "currency": "EUR", "total_minor": 1500, "created_by": manager.ID, "created_at": checkedIn,
	})
	insertExamFixture(t, ctx, "visit_payments", db.Values{
		"invoice_id": invoice, "amount_minor": 1500, "recorded_by": reception.ID, "created_at": checkedIn, "submission_key": "kiritimati",
	})
	admin := client.ActingAs(&manager)
	const cash = "/administration/cash-reconciliation?currency=EUR"
	admin.Get(cash).AssertOK().AssertProp("today", "2026-11-04").AssertProp("totals.received", 1500).
		AssertProp("entries.0.localTime", "05:20")
	admin.Get(cash+"&day=2026-11-03").AssertOK().AssertProp("totals.received", 0)
}
