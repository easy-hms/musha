package visits_test

import (
	"fmt"
	"net/url"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"

	"app/features/users"
	"app/features/visits"
	"app/tests"
)

func TestClinicianCompletesConsultationOnce(t *testing.T) {
	client := tests.New(t)
	clinician := client.Create(users.Factory, assignClinician)
	visitID, page := consultation(t, client, true)
	staff := client.ActingAs(&clinician)
	form := url.Values{"version": {"1"}}

	staff.Get(page).AssertOK().AssertInertia("features/visits/page").AssertProp("canComplete", true)
	staff.Post(page+"/complete-consultation", form).AssertRedirect(page)
	staff.Post(page+"/complete-consultation", form).AssertRedirect(page)
	staff.Get(page).AssertOK().AssertInertia("features/visits/page").AssertProp("canComplete", false)

	client.AssertDatabaseHas("visits", db.Values{"id": visitID, "stage": visits.ConsultationCompleted, "version": 2})
	client.AssertDatabaseCount("visit_transitions", 1)
	client.AssertDatabaseHas("visit_transitions", db.Values{
		"visit_id": visitID, "actor_id": clinician.ID, "action": "complete_consultation",
		"from_stage": visits.Consulting, "to_stage": visits.ConsultationCompleted, "from_version": 1,
	})
}

func TestConsultationRejectsUnfinalizedExamsAndStaleVersions(t *testing.T) {
	client := tests.New(t)
	clinician := client.Create(users.Factory, assignClinician)
	staff := client.ActingAs(&clinician)
	draftID, draftPage := consultation(t, client, false)
	finalID, finalPage := consultation(t, client, true)

	staff.Get(draftPage).AssertOK().AssertInertia("features/visits/page").AssertProp("canComplete", false)
	staff.From(draftPage).Post(draftPage+"/complete-consultation", url.Values{"version": {"1"}}).
		AssertRedirectBackWithErrors("version").AssertInvalidMessage("version", "finalize the exam")
	staff.From(finalPage).Post(finalPage+"/complete-consultation", url.Values{"version": {"2"}}).
		AssertRedirectBackWithErrors("version").AssertInvalidMessage("version", "visit has changed")

	client.AssertDatabaseHas("visits", db.Values{"id": draftID, "stage": visits.Consulting, "version": 1})
	client.AssertDatabaseHas("visits", db.Values{"id": finalID, "stage": visits.Consulting, "version": 1})
	client.AssertDatabaseEmpty("visit_transitions")
}

func TestConsultationRequiresClinician(t *testing.T) {
	client := tests.New(t)
	staff := client.Create(users.Factory)
	_, page := consultation(t, client, true)

	client.Get(page).AssertRedirect("/login")
	client.ActingAs(&staff).Post(page+"/complete-consultation", url.Values{"version": {"1"}}).AssertForbidden()
	client.AssertDatabaseEmpty("visit_transitions")
}

func TestConsultationRollsBackWhenAuditWriteFails(t *testing.T) {
	client := tests.New(t)
	clinician := client.Create(users.Factory, assignClinician)
	visitID, page := consultation(t, client, true)
	_, err := db.Exec(client.Context(), `CREATE TRIGGER reject_transition BEFORE INSERT ON visit_transitions
		BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END`)
	if err != nil {
		t.Fatal(err)
	}

	client.ActingAs(&clinician).Post(page+"/complete-consultation", url.Values{"version": {"1"}}).AssertStatus(500)
	client.AssertDatabaseHas("visits", db.Values{"id": visitID, "stage": visits.Consulting, "version": 1})
	client.AssertDatabaseEmpty("visit_transitions")
}

func assignClinician(user *users.User) {
	user.Role = users.Clinician
}

func consultation(t *testing.T, client *laraveltest.Client, finalized bool) (int64, string) {
	t.Helper()
	visitID, err := db.Table("visits").InsertGetID(client.Context(), db.Values{"stage": visits.Consulting})
	if err != nil {
		t.Fatal(err)
	}
	exam := db.Values{"visit_id": visitID}
	if finalized {
		exam["finalized_at"] = time.Now().UTC()
	}
	if err := db.Table("optometry_exams").Insert(client.Context(), exam); err != nil {
		t.Fatal(err)
	}
	return visitID, fmt.Sprintf("/visits/%d", visitID)
}
