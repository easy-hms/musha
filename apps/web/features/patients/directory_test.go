package patients_test

import (
	"fmt"
	"testing"
	"time"

	"go.laravel.com/db"

	"app/features/users"
	"app/tests"
)

func TestPatientDirectoryFiltersAndSortsAcrossPages(t *testing.T) {
	client := tests.New(t)
	user := client.Create(users.Factory)
	staff := client.ActingAs(&user)
	var firstID int64
	for index := range 12 {
		id, err := db.Table("patients").InsertGetID(client.Context(), db.Values{
			"first_name": "Demo", "last_name": fmt.Sprintf("Patient %02d", index), "birth_date": "1990-01-01",
			"created_at": time.Now(), "updated_at": time.Now(),
		})
		if err != nil {
			t.Fatal(err)
		}
		if index == 0 {
			firstID = id
		}
	}
	if err := db.Table("visits").Insert(client.Context(), db.Values{
		"patient_id": firstID, "stage": "consulting", "checked_in_by": user.ID, "checked_in_at": time.Date(2026, 3, 8, 12, 0, 0, 0, time.UTC),
	}); err != nil {
		t.Fatal(err)
	}

	staff.Get("/patients").AssertOK().AssertInertia("features/patients/page").
		AssertProp("directory.rowCount", 12).AssertProp("summary.checkedIn", 1)
	query := map[string]any{"page": 2, "size": 10, "sort": "name", "desc": false, "status": "all"}
	staff.PostJSON("/patients/query", query).AssertOK().AssertJSONPath("rowCount", 12).
		AssertJSONPath("rows.0.lastName", "Patient 10")
	query["page"], query["status"] = 1, "checked_in"
	staff.PostJSON("/patients/query", query).AssertOK().AssertJSONPath("rowCount", 1).
		AssertJSONPath("rows.0.id", firstID)
	query["search"], query["status"], query["patientId"] = "Patient Demo 00", "checked_in", fmt.Sprint(firstID)
	query["birthDate"], query["lastVisitFrom"], query["lastVisitTo"] = "1990-01-01", "2026-03-08", "2026-03-08"
	staff.PostJSON("/patients/query", query).AssertOK().AssertJSONPath("rowCount", 1).
		AssertJSONPath("rows.0.id", firstID)
	query["birthDate"] = "1990-01-02"
	staff.PostJSON("/patients/query", query).AssertOK().AssertJSONPath("rowCount", 0)
	query["lastVisitFrom"] = "2026-03-09"
	staff.PostJSON("/patients/query", query).AssertInvalid("lastVisitTo")
	query["lastVisitFrom"], query["patientId"] = "2026-03-08", "0"
	staff.PostJSON("/patients/query", query).AssertInvalid("patientId")
	delete(query, "patientId")
	delete(query, "birthDate")
	delete(query, "lastVisitFrom")
	delete(query, "lastVisitTo")
	query["status"], query["search"] = "all", "Demo Patient 11"
	staff.PostJSON("/patients/query", query).AssertOK().AssertJSONPath("rowCount", 1).
		AssertJSONPath("rows.0.lastName", "Patient 11")
	query["search"] = fmt.Sprintf("#%d", firstID)
	staff.PostJSON("/patients/query", query).AssertOK().AssertJSONPath("rowCount", 1).
		AssertJSONPath("rows.0.id", firstID)
	query["sort"] = "patients.id DESC"
	staff.PostJSON("/patients/query", query).AssertInvalid("sort")
	client.PostJSON("/patients/query", query).AssertUnauthorized()
}
