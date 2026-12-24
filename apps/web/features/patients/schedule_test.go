package patients_test

import (
	"fmt"
	"testing"
	"time"
	"uuid"

	"go.laravel.com/db"

	"app/features/users"
	"app/tests"
)

func TestClinicScheduleShowsOneDayAndCountsActiveBookingsAcrossPatients(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	operator := client.Create(users.Factory)
	staff := client.ActingAs(&operator)
	firstPatient := dashboardPatient(t, ctx, "First")
	secondPatient := dashboardPatient(t, ctx, "Second")
	addBooking := func(patient uuid.UUID, startsAt, status string) {
		insertDashboardRow(t, ctx, "patient_appointments", db.Values{
			"patient_id": patient, "starts_at": startsAt, "status": status, "scheduled_by": operator.ID, "created_at": time.Now().UTC(),
		})
	}
	for index := range 10 {
		addBooking(firstPatient, fmt.Sprintf("2030-04-10T08:%02d", index), "scheduled")
	}
	addBooking(secondPatient, "2030-04-10T09:00", "cancelled")
	addBooking(secondPatient, "2030-04-11T00:00", "checked_in")
	addBooking(firstPatient, "2030-05-01T08:00", "scheduled")
	path := "/appointments?day=2030-04-10"
	client.Get(path).AssertRedirect("/login")
	staff.Get(path).AssertOK().AssertInertia("features/patients/schedule/page").AssertHeader("Cache-Control", "no-store").
		AssertProp("rowCount", 11).AssertPropCount("rows", 5).AssertProp("rows.0.startsAt", "2030-04-10T08:00").
		AssertProp("pageSizes", []int{5, 8}).
		AssertProp("monthCounts.2030-04-10", 10).AssertProp("monthCounts.2030-04-11", 1).
		AssertPropMissing("monthCounts.2030-05-01").AssertPropMissing("rows.0.birthDate").
		AssertProp("previousDay", "2030-04-09").AssertProp("nextDay", "2030-04-11")
	staff.Get(path+"&page=99").AssertOK().AssertProp("filters.page", 3).AssertPropCount("rows", 1).
		AssertProp("rows.0.patientId", secondPatient).AssertProp("rows.0.status", "cancelled")
	staff.Get(path+"&size=8").AssertOK().AssertPropCount("rows", 8)
	staff.Get(path+"&size=50").AssertOK().AssertProp("filters.size", 5).AssertPropCount("rows", 5)
	staff.Get("/appointments?day=2030-04-09").AssertOK().AssertProp("rowCount", 0)
	staff.Get("/appointments?day=2030-02-29").AssertStatus(400)
}
