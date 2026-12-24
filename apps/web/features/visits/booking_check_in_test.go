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

func TestBookingLinksOneVisitAndRetriesWithoutOpeningAnother(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	user := client.Create(users.Factory)
	staff := client.ActingAs(&user)
	patient := insertExamFixture(t, ctx, "patients", db.Values{"first_name": "Demo", "last_name": "Patient", "birth_date": "1970-01-01"})
	other := insertExamFixture(t, ctx, "patients", db.Values{"first_name": "Other", "last_name": "Patient", "birth_date": "1970-01-01"})
	now := time.Now()
	book := func(date time.Time) uuid.UUID {
		return insertExamFixture(t, ctx, "patient_appointments", db.Values{
			"patient_id": patient, "starts_at": date.Format("2006-01-02T15:04"), "scheduled_by": user.ID, "created_at": now.UTC(),
		})
	}
	booking, competing, future := book(now), book(now), book(now.AddDate(0, 0, 1))
	path := fmt.Sprintf("/patients/%s/appointments", patient)
	checkIn := fmt.Sprintf("%s/%s/check-in", path, booking)
	client.Post(checkIn, nil).AssertRedirect("/login")
	staff.Post(fmt.Sprintf("/patients/%s/appointments/%s/check-in", other, booking), nil).AssertNotFound()
	staff.Post(fmt.Sprintf("%s/%s/check-in", path, future), nil).AssertNotFound()
	client.AssertDatabaseEmpty("visits")
	staff.Post(checkIn, nil).AssertRedirect("/visits")
	visitID, err := db.Table("visits").Value[uuid.UUID](ctx, "id")
	if err != nil {
		t.Fatal(err)
	}
	staff.PostJSON(fmt.Sprintf("%s/%s/check-in", path, competing), map[string]any{}).AssertUnprocessable().AssertInvalid("appointment")
	client.AssertDatabaseHas("patient_appointments", db.Values{"id": competing, "status": "scheduled", "visit_id": nil})
	client.AssertDatabaseHas("patient_appointments", db.Values{"id": booking, "status": "checked_in", "visit_id": visitID, "resolved_by": user.ID})
	staff.Get(path+"?status=checked_in").AssertOK().AssertProp("rows.0.visitId", visitID).AssertProp("rowCount", 1)
	if _, err := db.Table("visits").WhereEq("id", visitID).Update(ctx, db.Values{"stage": visits.ConsultationCompleted}); err != nil {
		t.Fatal(err)
	}
	staff.Post(checkIn, nil).AssertRedirect("/visits")
	client.AssertDatabaseCount("visits", 1)
	client.AssertDatabaseCount("optometry_exams", 1)
}

func TestBookingEligibilityChangesAtClinicMidnight(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	operator := client.Create(users.Factory)
	staff := client.ActingAs(&operator)
	patient := insertExamFixture(t, ctx, "patients", db.Values{"first_name": "Demo", "last_name": "Boundary", "birth_date": "1970-01-01"})
	lastMinute := time.Date(2030, 4, 15, 23, 59, 0, 0, time.Local)
	firstMinute := lastMinute.Add(time.Minute)
	book := func(at time.Time) uuid.UUID {
		return insertExamFixture(t, ctx, "patient_appointments", db.Values{
			"patient_id": patient, "starts_at": at.Format("2006-01-02T15:04"), "scheduled_by": operator.ID, "created_at": lastMinute.UTC(),
		})
	}
	ending := fmt.Sprintf("/patients/%s/appointments/%s", patient, book(lastMinute))
	starting := fmt.Sprintf("/patients/%s/appointments/%s", patient, book(firstMinute))
	client.TravelTo(lastMinute)
	staff.Post(ending+"/no-show", nil).AssertNotFound()
	staff.Post(starting+"/check-in", nil).AssertNotFound()
	client.TravelTo(firstMinute)
	staff.Post(ending+"/check-in", nil).AssertNotFound()
	staff.Post(ending+"/no-show", nil).AssertRedirect(fmt.Sprintf("/patients/%s/appointments", patient))
	staff.Post(starting+"/check-in", nil).AssertRedirect("/visits")
	client.AssertDatabaseCount("visits", 1)
}
