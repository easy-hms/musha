package users_test

import (
	"fmt"
	"net/url"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/laraveltest"

	"app/features/users"
	"app/tests"
)

func TestHostCanRevokeAllSessionsAndDisableAndReenableStaff(t *testing.T) {
	client := tests.New(t)
	const password = "A-test-password-for-staff"
	hashed, err := hash.Make(client.Context(), password)
	if err != nil {
		t.Fatal(err)
	}
	staff := client.Create(users.Factory, func(user *users.User) { user.Password = hashed })
	other := client.Create(users.Factory, func(user *users.User) { user.Password = hashed })
	phone := client.NewBrowser()
	otherBrowser := client.NewBrowser()
	signIn := func(browser *laraveltest.Client, account users.User) {
		browser.Post("/login", url.Values{"email": {account.Email}, "password": {password}}).
			AssertRedirect("/visits").AssertAuthenticatedAs(&account)
	}
	command := func(action string) {
		client.Command("staff:"+action, laraveltest.Answer("Staff email", staff.Email)).AssertSuccessful()
	}
	signIn(client, staff)
	signIn(phone, staff)
	signIn(otherBrowser, other)
	client.Get("/patients").AssertOK()
	phone.Get("/visits").AssertOK()
	command("revoke-sessions")
	client.Get("/patients").AssertRedirect("/login").AssertGuest()
	phone.PostJSON("/visits/query", nil).AssertUnauthorized().AssertGuest()
	otherBrowser.Get("/patients").AssertOK()
	client.Post("/login", url.Values{"email": {staff.Email}, "password": {password}}).
		AssertRedirect("/patients").AssertAuthenticated()
	client.Get("/patients").AssertOK()
	signIn(phone, staff)
	command("disable")
	client.Get("/patients").AssertRedirect("/login").AssertGuest()
	blocked := client.NewBrowser()
	blocked.From("/login").Post("/login", url.Values{"email": {staff.Email}, "password": {password}}).
		AssertRedirectBackWithErrors("email").AssertGuest()
	command("enable")
	phone.Get("/patients").AssertRedirect("/login").AssertGuest()
	signIn(blocked, staff)
	blocked.Get("/patients").AssertOK()
	client.AssertDatabaseHas("users", db.Values{"id": staff.ID, "session_generation": 3, "disabled_at": nil})
}

func TestUnknownRoleCannotSignInOrKeepAnExistingSession(t *testing.T) {
	client := tests.New(t)
	const password = "A-test-password-for-staff"
	hashed, err := hash.Make(client.Context(), password)
	if err != nil {
		t.Fatal(err)
	}
	staff := client.Create(users.Factory, func(user *users.User) { user.Password = hashed })
	credentials := url.Values{"email": {staff.Email}, "password": {password}}
	client.Post("/login", credentials).AssertRedirect("/visits").AssertAuthenticated()
	if _, err := db.Table("users").WhereEq("id", staff.ID).Update(client.Context(), db.Values{"role": "unrecognized"}); err != nil {
		t.Fatal(err)
	}
	client.PostJSON("/visits/1/invoice/payments", nil).AssertUnauthorized().AssertGuest()
	client.Get("/patients").AssertRedirect("/login")
	client.From("/login").Post("/login", credentials).AssertRedirectBackWithErrors("email").AssertGuest()
}

func TestHostProvisionedAdminCanSignInAndBeDisabled(t *testing.T) {
	client := tests.New(t)
	const email = "administrator@example.test"
	const password = "A-test-password-for-admin"
	client.Command("staff:add-admin",
		laraveltest.Answer("Clinic name", "Synthetic Optometry"),
		laraveltest.Answer("Clinic timezone", "Africa/Harare"),
		laraveltest.Answer("Staff name", "Billing Administrator"),
		laraveltest.Answer("Staff email", email),
		laraveltest.Answer("Choose a password (12–72 bytes)", password),
		laraveltest.Answer("Repeat the password", password),
	).AssertSuccessful()
	client.AssertDatabaseHas("users", db.Values{"email": email, "role": users.Admin})
	client.AssertDatabaseHas("clinic_installation", db.Values{"name": "Synthetic Optometry", "timezone": "Africa/Harare"})
	credentials := url.Values{"email": {email}, "password": {password}}
	client.Post("/login", credentials).AssertRedirect("/visits").AssertAuthenticated()
	client.Get("/patients").AssertOK()
	client.Get("/visits/1").AssertForbidden()
	client.Command("staff:disable", laraveltest.Answer("Staff email", email)).AssertSuccessful()
	client.PostJSON("/visits/1/invoice/events", nil).AssertUnauthorized().AssertGuest()
	client.Command("staff:enable", laraveltest.Answer("Staff email", email)).AssertSuccessful()
	client.Post("/login", credentials).AssertRedirect("/visits").AssertAuthenticated()
}

func TestBrowserCannotCreateOrChangeAnAdministrator(t *testing.T) {
	client := tests.New(t)
	admin := client.Create(users.Factory, func(user *users.User) { user.Role = users.Admin })
	staff := client.Create(users.Factory)
	path := "/administration/staff"
	client.ActingAs(&staff).PostJSON(path, nil).AssertForbidden()
	client.ActingAs(&staff).PostJSON(path+"/import", nil).AssertForbidden()
	client.ActingAs(&staff).PostJSON(fmt.Sprintf("%s/%d/activation", path, staff.ID), nil).AssertForbidden()
	management := client.ActingAs(&admin)
	management.PostJSON(path, map[string]string{
		"name": "Escalation test", "email": "escalation@example.test", "role": users.Admin, "password": "A-long-test-password",
	}).AssertUnprocessable().AssertInvalid("role")
	management.PostJSON(fmt.Sprintf("%s/%d/access", path, admin.ID), map[string]string{"action": "disable"}).
		AssertUnprocessable().AssertInvalid("action")
	client.AssertDatabaseHas("users", db.Values{"id": admin.ID, "disabled_at": nil})
}
