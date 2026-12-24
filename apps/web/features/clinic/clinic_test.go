package clinic_test

import (
	"regexp"
	"testing"

	"go.laravel.com/db"

	"app/features/clinic"
	"app/tests"
)

func TestEveryDatabaseStartsWithItsOwnClinicIdentity(t *testing.T) {
	client := tests.New(t)
	installation, err := clinic.Load(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	if !regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`).MatchString(installation.ClinicID) {
		t.Fatalf("clinic ID %q is not a UUIDv7", installation.ClinicID)
	}
	if installation.Name != nil || installation.Timezone != nil {
		t.Fatalf("a new clinic has no name or timezone until setup, got %+v", installation)
	}
	other, err := clinic.Load(tests.New(t).Context())
	if err != nil {
		t.Fatal(err)
	}
	if other.ClinicID == installation.ClinicID {
		t.Fatal("two databases share a clinic ID")
	}
}

func TestHostSetsTheClinicTimezone(t *testing.T) {
	client := tests.New(t)
	client.Command("clinic:timezone Africa/Harare").AssertSuccessful()
	client.AssertDatabaseHas("clinic_installation", db.Values{"id": 1, "timezone": "Africa/Harare"})
	for _, zone := range []string{"Local", "Mars/Olympus_Mons"} {
		client.Command("clinic:timezone " + zone).AssertFailed()
	}
	client.Command("clinic:timezone").AssertFailed()
	client.AssertDatabaseHas("clinic_installation", db.Values{"id": 1, "timezone": "Africa/Harare"})
	if got := clinic.Location(client.Context()).String(); got != "Africa/Harare" {
		t.Fatalf("clinic location = %s, want Africa/Harare", got)
	}
}
