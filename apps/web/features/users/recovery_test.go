package users_test

import (
	"encoding/json"
	"fmt"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"

	"app/features/users"
	"app/tests"
)

func TestStaffRecoveryIsAdminIssuedAndSingleUse(t *testing.T) {
	client := tests.New(t)
	member := client.Create(users.Factory)
	manager := client.Create(users.Factory, func(user *users.User) { user.Role = users.Admin })
	pending := client.Create(users.Factory, func(user *users.User) {
		user.PasswordSetupRequired = true
		now := time.Now().UTC()
		user.DisabledAt = &now
	})
	const root = "http://127.0.0.1:8000"
	const recovery = root + "/staff/recover"
	endpoint := fmt.Sprintf("%s/administration/staff/%d/recovery", root, member.ID)
	admin := client.ActingAs(&manager).WithIP("127.0.0.1")
	client.ActingAs(&member).PostJSON(endpoint, nil).AssertForbidden()
	client.ActingAs(&manager).WithIP("192.0.2.10").PostJSON(endpoint, nil).AssertNotFound()
	admin.PostJSON(fmt.Sprintf("%s/administration/staff/%d/recovery", root, manager.ID), nil).AssertNotFound()
	admin.PostJSON(fmt.Sprintf("%s/administration/staff/%d/recovery", root, pending.ID), nil).AssertNotFound()
	issue := func() string {
		t.Helper()
		response := admin.PostJSON(endpoint, nil).AssertOK().AssertHeader("Cache-Control", "no-store")
		var result struct{ Links []struct{ Token string } }
		if err := json.Unmarshal([]byte(response.Body), &result); err != nil || len(result.Links) != 1 {
			t.Fatalf("Expected a single recovery link: %v", err)
		}
		return result.Links[0].Token
	}
	first, current := issue(), issue()
	guest := client.NewBrowser().WithIP("127.0.0.1")
	const password = "A-synthetic-recovered-password"
	fields := map[string]string{"setupToken": first, "password": password, "passwordConfirmation": password}
	guest.PostJSON(recovery, fields).AssertUnprocessable().AssertInvalid("setupToken")
	if _, err := db.Table("users").WhereEq("id", member.ID).Update(client.Context(), db.Values{"recovery_token_expires_at": time.Now().UTC().Add(-time.Minute)}); err != nil {
		t.Fatal(err)
	}
	fields["setupToken"] = current
	guest.PostJSON(recovery, fields).AssertUnprocessable().AssertInvalid("setupToken")
	fields["setupToken"] = issue()
	access := fmt.Sprintf("%s/administration/staff/%d/access", root, member.ID)
	admin.PostJSON(access, map[string]string{"action": "disable"}).AssertRedirect("/administration/staff")
	admin.PostJSON(endpoint, nil).AssertNotFound()
	admin.PostJSON(access, map[string]string{"action": "enable"}).AssertRedirect("/administration/staff")
	guest.PostJSON(recovery, fields).AssertUnprocessable().AssertInvalid("setupToken")
	fields["setupToken"] = issue()
	client.NewBrowser().WithIP("192.0.2.10").PostJSON(recovery, fields).AssertNotFound()
	guest.PostJSON(recovery, fields).AssertRedirect("/login").AssertGuest()
	guest.PostJSON(recovery, fields).AssertUnprocessable().AssertInvalid("setupToken")
	guest.PostJSON(root+"/login", map[string]string{"email": member.Email, "password": password}).AssertRedirect("/visits").AssertAuthenticatedAs(&member)
	client.AssertDatabaseHas("users", db.Values{"id": member.ID, "recovery_token_digest": nil, "recovery_token_expires_at": nil})
}

func TestHostCanResetAdministratorPasswordAndRevokeSessions(t *testing.T) {
	client := tests.New(t)
	const email, old = "host-admin@example.test", "Old-administrator-password"
	client.Command("staff:add-admin", laraveltest.Answer("Clinic name", "Synthetic Optometry"),
		laraveltest.Answer("Clinic timezone", "Africa/Harare"), laraveltest.Answer("Staff name", "Host admin"), laraveltest.Answer("Staff email", email),
		laraveltest.Answer("Choose a password (12–72 bytes)", old), laraveltest.Answer("Repeat the password", old)).AssertSuccessful()
	active := client.NewBrowser()
	active.PostJSON("/login", map[string]string{"email": email, "password": old}).AssertRedirect("/visits").AssertAuthenticated()
	const updated = "New-administrator-password"
	client.Command("staff:reset-password", laraveltest.Answer("Staff email", email),
		laraveltest.Answer("Choose a password (12–72 bytes)", updated), laraveltest.Answer("Repeat the password", updated)).AssertSuccessful()
	active.Get("/visits").AssertRedirect("/login").AssertGuest()
	client.PostJSON("/login", map[string]string{"email": email, "password": updated}).AssertRedirect("/visits").AssertAuthenticated()
}
