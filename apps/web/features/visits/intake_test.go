package visits_test

import (
	"fmt"
	"net/url"
	"testing"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/hash"

	"app/features/users"
	"app/features/visits"
	"app/tests"
)

func TestStaffSignsInAndCompletesAPatientVisit(t *testing.T) {
	client := tests.New(t)
	const password = "Test-clinician-password"
	encoded, err := hash.Make(client.Context(), password)
	if err != nil {
		t.Fatal(err)
	}
	clinician := client.Create(users.Factory, func(user *users.User) {
		user.Email = "clinician@example.test"
		user.Role = users.Clinician
		user.Password = encoded
	})

	client.Get("/patients").AssertRedirect("/login")
	client.From("/login").Post("/login", url.Values{"email": {clinician.Email}, "password": {"bad-password"}}).
		AssertRedirectBackWithErrors("email")
	client.Post("/login", url.Values{"email": {clinician.Email}, "password": {password}}).AssertRedirect("/patients")
	client.Get("/patients").AssertOK().AssertInertia("features/patients/page")

	client.From("/patients").Post("/patients", url.Values{
		"firstName": {"Jordan"}, "lastName": {"Reed"}, "birthDate": {"2099-04-09"},
	}).AssertRedirectBackWithErrors("birthDate")
	registration := client.Post("/patients", url.Values{
		"firstName": {"Jordan"}, "lastName": {"Reed"}, "birthDate": {"1995-04-09"},
	})
	patientID, err := db.Table("patients").Value[uuid.UUID](client.Context(), "id")
	if err != nil {
		t.Fatal(err)
	}
	registration.AssertRedirect(fmt.Sprintf("/patients/%s", patientID))
	checkIn := fmt.Sprintf("/patients/%s/check-in", patientID)
	checkInResponse := client.Post(checkIn, nil)
	visitID, err := db.Table("visits").Value[uuid.UUID](client.Context(), "id")
	if err != nil {
		t.Fatal(err)
	}
	visitPage := fmt.Sprintf("/visits/%s", visitID)
	checkInResponse.AssertRedirect(visitPage)
	client.Post(checkIn, nil).AssertRedirect(visitPage)
	client.AssertDatabaseCount("visits", 1)
	client.AssertDatabaseCount("optometry_exams", 1)
	client.Get("/visits").AssertOK().AssertInertia("features/visits/queue/page")
	client.Get(visitPage).AssertOK().AssertInertia("features/visits/page").AssertProp("canEditExam", true)

	examAction := visitPage + "/exam"
	client.From(visitPage).Post(examAction, url.Values{"intent": {"finalize"}, "examVersion": {"1"}}).
		AssertRedirectBackWithErrors("review")
	client.Post(examAction, url.Values{"intent": {"draft"}, "examVersion": {"1"}, "historyNotes": {"Example history"}}).
		AssertRedirect(visitPage)
	client.From(visitPage).Post(examAction, url.Values{"intent": {"finalize"}, "examVersion": {"1"}, "assessment": {"Example findings"}}).
		AssertRedirectBackWithErrors("examVersion")
	client.Post(examAction, url.Values{"intent": {"finalize"}, "examVersion": {"2"}, "assessment": {"Example findings"}}).
		AssertRedirect(visitPage)
	client.From(visitPage).Post(examAction, url.Values{"intent": {"draft"}, "examVersion": {"3"}}).
		AssertRedirectBackWithErrors("examVersion")
	client.AssertDatabaseHas("optometry_exams", db.Values{"visit_id": visitID, "recorded_by": clinician.ID, "assessment": "Example findings", "version": 3})

	client.Post(visitPage+"/complete-consultation", url.Values{"version": {"1"}}).AssertRedirect(visitPage)
	client.AssertDatabaseHas("visits", db.Values{"id": visitID, "patient_id": patientID, "checked_in_by": clinician.ID, "stage": visits.ConsultationCompleted})
	client.Post("/logout", nil).AssertRedirect("/login")
	client.Get(visitPage).AssertRedirect("/login")
}

func TestReceptionCanCheckInButCannotReadOrEditExam(t *testing.T) {
	client := tests.New(t)
	reception := client.Create(users.Factory)
	staff := client.ActingAs(&reception)
	registration := staff.Post("/patients", url.Values{"firstName": {"Jordan"}, "lastName": {"Reed"}, "birthDate": {"1995-04-09"}})
	patientID, err := db.Table("patients").Value[uuid.UUID](client.Context(), "id")
	if err != nil {
		t.Fatal(err)
	}
	registration.AssertRedirect(fmt.Sprintf("/patients/%s", patientID))
	staff.Post(fmt.Sprintf("/patients/%s/check-in", patientID), nil).AssertRedirect("/visits")
	visitID, err := db.Table("visits").Value[uuid.UUID](client.Context(), "id")
	if err != nil {
		t.Fatal(err)
	}
	page := fmt.Sprintf("/visits/%s", visitID)
	staff.Get(page).AssertForbidden()
	staff.Post(page+"/exam", nil).AssertForbidden()
}
