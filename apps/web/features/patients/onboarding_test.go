package patients_test

import (
	"fmt"
	"net/url"
	"testing"
	"uuid"

	"go.laravel.com/db"

	"app/features/users"
	"app/tests"
)

func TestOnboardingCanReviewMatchesAndRegisterWithoutCheckingIn(t *testing.T) {
	client := tests.New(t)
	guest := client.Get("/patients/new")
	guest.AssertRedirect("/login")
	user := client.Create(users.Factory)
	staff := client.ActingAs(&user)
	staff.Get("/patients/new").AssertOK().AssertInertia("features/patients/onboarding/page")
	registration := staff.Post("/patients", url.Values{
		"firstName": {"Alex"}, "lastName": {"Reed"}, "birthDate": {"1994-01-20"}, "intent": {"register"},
		"email": {"alex@example.test"}, "phone": {"+1 202 555 0136"},
	})
	patientID, err := db.Table("patients").Value[uuid.UUID](client.Context(), "id")
	if err != nil {
		t.Fatal(err)
	}
	profile := fmt.Sprintf("/patients/%s", patientID)
	registration.AssertRedirect(profile)
	staff.Get(profile).AssertOK().AssertInertia("features/patients/profile/page").
		AssertProp("email", "alex@example.test").AssertProp("phone", "+1 202 555 0136")
	staff.PostJSON("/patients/matches", map[string]string{"firstName": "alex", "lastName": "REED", "birthDate": "1994-01-20"}).
		AssertOK().AssertJSONPath("0.id", patientID).AssertJSONMissingPath("0.email").AssertJSONMissingPath("0.phone")
	client.AssertDatabaseEmpty("visits")
}

func TestOnboardingCheckInCommitsOrRollsBackTheWholeIntake(t *testing.T) {
	client := tests.New(t)
	user := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	staff := client.ActingAs(&user)
	intake := url.Values{"firstName": {"Alex"}, "lastName": {"Reed"}, "birthDate": {"1994-01-20"}, "intent": {"check_in"}}
	if _, err := db.Exec(client.Context(), `CREATE TRIGGER reject_new_exam BEFORE INSERT ON optometry_exams
		BEGIN SELECT RAISE(ABORT, 'exam unavailable'); END`); err != nil {
		t.Fatal(err)
	}
	staff.Post("/patients", intake).AssertStatus(500)
	client.AssertDatabaseEmpty("patients")
	client.AssertDatabaseEmpty("visits")
	if _, err := db.Exec(client.Context(), "DROP TRIGGER reject_new_exam"); err != nil {
		t.Fatal(err)
	}
	response := staff.Post("/patients", intake)
	visitID, err := db.Table("visits").Value[uuid.UUID](client.Context(), "id")
	if err != nil {
		t.Fatal(err)
	}
	response.AssertRedirect(fmt.Sprintf("/visits/%s", visitID))
	client.AssertDatabaseCount("patients", 1)
	client.AssertDatabaseHas("optometry_exams", db.Values{"visit_id": visitID, "finalized_at": nil})
}

func TestOnboardingRecordsCoverageAndLinksReferralWithoutExposingClinicalNotes(t *testing.T) {
	client := tests.New(t)
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	reception := client.Create(users.Factory)
	staff := client.ActingAs(&clinician)
	form := url.Values{
		"firstName": {"Sam"}, "lastName": {"Reed"}, "birthDate": {"1994-01-20"}, "intent": {"check_in"},
		"insuranceProvider": {"Demo Health"}, "insuranceRelationship": {"parent"},
		"referralSource": {"clinician"}, "referralReason": {"Synthetic clinical reason"},
	}
	staff.From("/patients/new").Post("/patients", form).
		AssertRedirectBackWithErrors("insuranceMemberId", "insurancePolicyholder", "referralReferrer")
	client.AssertDatabaseEmpty("patients")
	form.Set("insuranceMemberId", "DEMO-103")
	form.Set("insurancePolicyholder", "Jordan Reed")
	form.Set("referralReferrer", "Demo Eye Clinic")
	response := staff.Post("/patients", form)
	patientID, err := db.Table("patients").Value[uuid.UUID](client.Context(), "id")
	if err != nil {
		t.Fatal(err)
	}
	visitID, err := db.Table("visits").Value[uuid.UUID](client.Context(), "id")
	if err != nil {
		t.Fatal(err)
	}
	response.AssertRedirect(fmt.Sprintf("/visits/%s", visitID))
	client.AssertDatabaseHas("patient_coverages", db.Values{
		"patient_id": patientID, "member_id": "DEMO-103", "status": "recorded", "recorded_by": clinician.ID,
	})
	client.AssertDatabaseHas("patient_referrals", db.Values{"patient_id": patientID, "visit_id": visitID})
	profile := fmt.Sprintf("/patients/%s", patientID)
	staff.Get(profile).AssertOK().AssertInertia("features/patients/profile/page").
		AssertProp("referrals.0.reason", "Synthetic clinical reason")
	client.ActingAs(&reception).Get(profile).AssertOK().AssertInertia("features/patients/profile/page").
		AssertPropMissing("referrals.0.reason")
}

func TestReceptionCanAddMoreCoverageAndAReferralFromProfile(t *testing.T) {
	client := tests.New(t)
	reception := client.Create(users.Factory)
	staff := client.ActingAs(&reception)
	staff.Post("/patients", url.Values{"firstName": {"Sam"}, "lastName": {"Reed"}, "birthDate": {"1994-01-20"}})
	patientID, err := db.Table("patients").Value[uuid.UUID](client.Context(), "id")
	if err != nil {
		t.Fatal(err)
	}
	profile := fmt.Sprintf("/patients/%s", patientID)
	for _, member := range []string{"DEMO-1", "DEMO-2"} {
		staff.Post(profile+"/coverages", url.Values{
			"insuranceProvider": {"Demo Health"}, "insuranceMemberId": {member}, "insuranceRelationship": {"self"},
		}).AssertRedirect(profile)
	}
	staff.Post(profile+"/referrals", url.Values{"referralSource": {"self"}}).AssertRedirect(profile)
	client.AssertDatabaseCount("patient_coverages", 2)
	client.AssertDatabaseHas("patient_referrals", db.Values{"patient_id": patientID, "visit_id": nil})
}
