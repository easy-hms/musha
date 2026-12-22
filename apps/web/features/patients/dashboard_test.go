package patients_test

import (
	"context"
	"fmt"
	"net/url"
	"testing"
	"time"

	"go.laravel.com/db"

	"app/features/users"
	"app/tests"
)

func TestDemographicEditsAreVersionedAndAudited(t *testing.T) {
	client := tests.New(t)
	user := client.Create(users.Factory)
	staff := client.ActingAs(&user)
	patientID := dashboardPatient(t, client.Context(), "Reed")
	profile := fmt.Sprintf("/patients/%d", patientID)
	edit := profile + "/edit"
	client.Get(edit).AssertRedirect("/login")
	staff.Get(edit).AssertOK().AssertInertia("features/patients/profile/edit/page").AssertProp("version", 1)
	fields := url.Values{
		"firstName": {"Alex"}, "lastName": {"Brooks"}, "birthDate": {"1994-01-20"}, "version": {"1"},
		"email": {"alex@example.test"},
	}
	staff.From(edit).Patch(profile, fields).AssertRedirect(profile)
	staff.Get(profile).AssertOK().AssertProp("patient.lastName", "Brooks").AssertProp("phone", nil).
		AssertProp("email", "alex@example.test").AssertProp("demographicsChanges.0.fields", "Last name, Phone, Email").
		AssertProp("demographicsChanges.0.actor", user.Name)
	client.AssertDatabaseHas("patient_demographics_changes", db.Values{
		"patient_id": patientID, "actor_id": user.ID, "version": 2, "fields": "Last name, Phone, Email",
	})
	fields.Set("lastName", "Stale")
	staff.From(edit).Patch(profile, fields).AssertRedirectBackWithErrors("version")
	fields.Set("version", "2")
	fields.Set("birthDate", "2099-02-01")
	staff.From(edit).Patch(profile, fields).AssertRedirectBackWithErrors("birthDate")
	fields.Set("birthDate", "1994-01-20")
	if _, err := db.Exec(client.Context(), `CREATE TRIGGER reject_demographic_audit BEFORE INSERT ON patient_demographics_changes
		BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END`); err != nil {
		t.Fatal(err)
	}
	staff.From(edit).Patch(profile, fields).AssertStatus(500)
	client.AssertDatabaseHas("patients", db.Values{"id": patientID, "last_name": "Brooks", "demographics_version": 2})
	fields.Set("lastName", "Brooks")
	staff.From(edit).Patch(profile, fields).AssertRedirect(profile)
	staff.Get(profile).AssertOK().AssertPropCount("demographicsChanges", 1)
}

func TestPatientAppointmentPreviewsFiltersPaginationAndCancellation(t *testing.T) {
	client := tests.New(t)
	user := client.Create(users.Factory)
	staff := client.ActingAs(&user)
	patientID := dashboardPatient(t, client.Context(), "Reed")
	otherID := dashboardPatient(t, client.Context(), "Other")
	profile := fmt.Sprintf("/patients/%d", patientID)
	appointments := profile + "/appointments"
	staff.Get(appointments + "/new").AssertOK().AssertInertia("features/patients/profile/schedule/page")
	const clockFormat = "2006-01-02T15:04"
	now := time.Now()
	tomorrow := now.AddDate(0, 0, 1).Format(clockFormat)
	yesterday := now.AddDate(0, 0, -1).Format(clockFormat)
	staff.From(appointments+"/new").Post(appointments, url.Values{"startsAt": {yesterday}}).
		AssertRedirectBackWithErrors("startsAt")
	staff.Post(appointments, url.Values{"startsAt": {tomorrow}}).AssertRedirect(profile)
	appointmentID, err := db.Table("patient_appointments").Value[int64](client.Context(), "id")
	if err != nil {
		t.Fatal(err)
	}
	for offset := range 12 {
		insertDashboardRow(t, client.Context(), "patient_appointments", db.Values{
			"patient_id": patientID, "starts_at": now.AddDate(0, 0, offset+2).Format(clockFormat),
			"scheduled_by": user.ID, "created_at": now.UTC(),
		})
	}
	pastID := insertDashboardRow(t, client.Context(), "patient_appointments", db.Values{
		"patient_id": patientID, "starts_at": yesterday, "scheduled_by": user.ID, "created_at": now.UTC(),
	})
	insertDashboardRow(t, client.Context(), "patient_appointments", db.Values{
		"patient_id": otherID, "starts_at": tomorrow, "scheduled_by": user.ID, "created_at": now.UTC(),
	})
	staff.Get(profile).AssertOK().AssertPropCount("activity.upcoming", 3).
		AssertProp("activity.upcoming.0.id", appointmentID).AssertProp("activity.past.0.id", pastID)
	staff.Get(appointments+"?period=upcoming&status=scheduled&page=2").AssertOK().
		AssertProp("filters.page", 2).AssertProp("rowCount", 13).AssertPropCount("rows", 3)
	staff.Get(appointments+"?from="+tomorrow[:10]+"&to="+tomorrow[:10]).AssertOK().
		AssertProp("rowCount", 1).AssertProp("rows.0.id", appointmentID)
	staff.Get(appointments+"?page=invalid&size=0").AssertOK().AssertProp("filters.page", 1).AssertProp("filters.size", 10)
	staff.Post(fmt.Sprintf("/patients/%d/appointments/%d/cancel", otherID, appointmentID), nil).AssertNotFound()
	staff.From(appointments).Post(fmt.Sprintf("%s/%d/cancel", appointments, appointmentID), nil).AssertRedirectBack()
	staff.Get(appointments+"?status=cancelled").AssertOK().AssertProp("rowCount", 1).
		AssertProp("rows.0.id", appointmentID)
	staff.Get(profile).AssertOK().AssertProp("activity.upcoming.0.startsAt", now.AddDate(0, 0, 2).Format(clockFormat))
	client.AssertDatabaseEmpty("visits")
}

func TestPatientVisitHistoryIsScopedAndDoesNotExposeExamContent(t *testing.T) {
	client := tests.New(t)
	reception := client.Create(users.Factory)
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	patientID := dashboardPatient(t, client.Context(), "Reed")
	otherID := dashboardPatient(t, client.Context(), "Other")
	profile := fmt.Sprintf("/patients/%d", patientID)
	yesterday := time.Now().AddDate(0, 0, -1)
	visitID := insertDashboardRow(t, client.Context(), "visits", db.Values{
		"patient_id": patientID, "stage": "consultation_completed", "checked_in_at": yesterday.UTC(),
	})
	insertDashboardRow(t, client.Context(), "visits", db.Values{
		"patient_id": otherID, "stage": "consultation_completed", "checked_in_at": yesterday.UTC(),
	})
	insertDashboardRow(t, client.Context(), "optometry_exams", db.Values{"visit_id": visitID, "findings": "Synthetic finding"})
	path := profile + "/visits"
	client.Get(path).AssertRedirect("/login")
	staff := client.ActingAs(&reception)
	staff.Get(profile).AssertOK().AssertProp("activity.visits.0.id", visitID).AssertProp("canViewVisit", false)
	staff.Get(path+"?status=consultation_completed&from="+yesterday.Format(time.DateOnly)).AssertOK().
		AssertProp("rowCount", 1).AssertProp("rows.0.id", visitID).
		AssertProp("rows.0.startsAt", yesterday.Format("2006-01-02T15:04")).AssertPropMissing("rows.0.findings")
	staff.Get(path+"?status=consulting").AssertOK().AssertProp("rowCount", 0)
	staff.Get(fmt.Sprintf("/visits/%d", visitID)).AssertForbidden()
	client.ActingAs(&clinician).Get(path).AssertOK().AssertProp("canViewVisit", true)
}

func TestAppointmentRescheduleNoShowAndExplicitRecallBooking(t *testing.T) {
	client := tests.New(t)
	user := client.Create(users.Factory)
	staff := client.ActingAs(&user)
	ctx := client.Context()
	patient := dashboardPatient(t, ctx, "Example")
	other := dashboardPatient(t, ctx, "Different")
	profile := fmt.Sprintf("/patients/%d", patient)
	path := profile + "/appointments"
	now := time.Now()
	tomorrow := now.AddDate(0, 0, 1).Format("2006-01-02T15:04")
	yesterday := now.AddDate(0, 0, -1).Format("2006-01-02T15:04")
	booking := insertDashboardRow(t, ctx, "patient_appointments", db.Values{
		"patient_id": patient, "starts_at": yesterday, "scheduled_by": user.ID, "created_at": now.UTC(),
	})
	reschedule := fmt.Sprintf("%s/%d/reschedule", path, booking)
	staff.Get(reschedule).AssertOK().AssertProp("originalStartsAt", yesterday)
	staff.Post(reschedule, url.Values{"startsAt": {tomorrow}}).AssertRedirect(path)
	staff.Post(reschedule, url.Values{"startsAt": {tomorrow}}).AssertNotFound()
	staff.Get(path+"?status=scheduled").AssertOK().AssertProp("rows.0.replacesId", booking)
	client.AssertDatabaseHas("patient_appointments", db.Values{"id": booking, "starts_at": yesterday, "status": "rescheduled", "resolved_by": user.ID})
	missed := insertDashboardRow(t, ctx, "patient_appointments", db.Values{
		"patient_id": patient, "starts_at": yesterday, "scheduled_by": user.ID, "created_at": now.UTC(),
	})
	staff.Post(fmt.Sprintf("%s/%d/no-show", path, missed), nil).AssertRedirect(path)
	staff.Get(path+"?status=no_show").AssertOK().AssertProp("rows.0.id", missed)
	visit := insertDashboardRow(t, ctx, "visits", db.Values{"patient_id": patient, "stage": "consultation_completed"})
	exam := insertDashboardRow(t, ctx, "optometry_exams", db.Values{
		"visit_id": visit, "finalized_at": now.UTC(), "recall_date": tomorrow[:10], "assessment": "Private clinical content",
	})
	recall := fmt.Sprintf("%s/recalls/%d/booking", profile, exam)
	staff.Get(path).AssertOK().AssertProp("recalls.0.examId", exam).AssertPropMissing("recalls.0.assessment")
	staff.Post(fmt.Sprintf("/patients/%d/recalls/%d/booking", other, exam), url.Values{"startsAt": {tomorrow}}).AssertNotFound()
	staff.Get(recall).AssertOK().AssertProp("recall.date", tomorrow[:10])
	for range 2 {
		staff.Post(recall, url.Values{"startsAt": {tomorrow}}).AssertRedirect(path)
	}
	client.AssertDatabaseCount("patient_appointments", 4)
	client.AssertDatabaseHas("patient_appointments", db.Values{"patient_id": patient, "recall_exam_id": exam, "starts_at": tomorrow})
	client.AssertDatabaseCount("visits", 1)
}

func dashboardPatient(t *testing.T, ctx context.Context, lastName string) int64 {
	t.Helper()
	return insertDashboardRow(t, ctx, "patients", db.Values{
		"first_name": "Alex", "last_name": lastName, "birth_date": "1994-01-20", "phone": "+1 202 555 0136",
	})
}

func insertDashboardRow(t *testing.T, ctx context.Context, table string, values db.Values) int64 {
	t.Helper()
	id, err := db.Table(table).InsertGetID(ctx, values)
	if err != nil {
		t.Fatal(err)
	}
	return id
}
