package users_test

import (
	"strings"
	"testing"

	"go.laravel.com/db"

	"app/features/users"
	"app/tests"
)

func TestClinicSetupIsLocalAuthenticatedByLauncherAndClosesAfterUse(t *testing.T) {
	token := strings.Repeat("a", 64)
	t.Setenv("EASY_HMS_MUSHA_SETUP_TOKEN", token)
	client := tests.New(t)
	const origin = "http://127.0.0.1:8000"
	const setup = origin + "/setup"
	local := client.WithIP("127.0.0.1")
	remote := client.WithIP("192.0.2.11")
	fields := map[string]string{
		"clinicName": "Synthetic Optometry", "timezone": "Africa/Harare", "name": "First Admin", "email": "admin@example.test",
		"password": "synthetic-long-password", "passwordConfirmation": "synthetic-long-password", "setupToken": token,
	}
	remote.Get(setup).AssertNotFound()
	remote.PostJSON(setup, fields).AssertNotFound()
	local.Get(setup).AssertOK().AssertInertia("features/users/setup/page").AssertDontSee(token)
	fields["setupToken"] = "wrong"
	local.PostJSON(setup, fields).AssertNotFound()
	fields["setupToken"] = token
	fields["passwordConfirmation"] = "synthetic-different-password"
	local.PostJSON(setup, fields).AssertUnprocessable().AssertInvalid("passwordConfirmation")
	client.AssertDatabaseEmpty("users")
	fields["passwordConfirmation"] = fields["password"]
	fields["timezone"] = "Local"
	local.PostJSON(setup, fields).AssertUnprocessable().AssertInvalid("timezone")
	fields["timezone"] = "Mars/Olympus_Mons"
	local.PostJSON(setup, fields).AssertUnprocessable().AssertInvalid("timezone")
	client.AssertDatabaseEmpty("users")
	fields["timezone"] = "Africa/Harare"
	local.PostJSON(setup, fields).AssertRedirect("/administration/staff").AssertAuthenticated()
	local.Get(origin+"/administration/staff").AssertOK().AssertProp("clinicName", "Synthetic Optometry").
		AssertProp("clinicTimezone", "Africa/Harare").AssertProp("staffRole", users.Admin)
	local.Get(setup).AssertRedirect("/login")
	local.PostJSON(setup, fields).AssertNotFound()
	client.AssertDatabaseCount("users", 1)
	client.AssertDatabaseHas("clinic_installation", db.Values{"id": 1, "name": "Synthetic Optometry", "timezone": "Africa/Harare"})
}

func TestClinicSetupIsNotRegisteredWithoutLauncher(t *testing.T) {
	t.Setenv("EASY_HMS_MUSHA_SETUP_TOKEN", "")
	client := tests.New(t)
	client.WithIP("127.0.0.1").Get("http://127.0.0.1:8000/setup").AssertNotFound()
}
