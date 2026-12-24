package users_test

import (
	"crypto/sha256"
	"fmt"
	"strings"
	"testing"
	"time"
	"uuid"

	"go.laravel.com/db"

	"app/features/users"
	"app/tests"
)

func TestStaffSetupLinkCannotBeUsedAfterExpiryOrActivation(t *testing.T) {
	client := tests.New(t)
	member := client.Create(users.Factory)
	admin := client.Create(users.Factory, func(user *users.User) { user.Role = users.Admin })
	const root = "http://127.0.0.1:8000"
	endpoint := root + "/staff/setup"
	client.ActingAs(&member).PostJSON(root+"/administration/staff/setup-links", nil).AssertForbidden()
	client.ActingAs(&admin).WithIP("127.0.0.1").PostJSON(root+"/administration/staff/setup-links", map[string]any{"ids": []uuid.UUID{admin.ID}}).
		AssertUnprocessable().AssertInvalid("ids")
	token := strings.Repeat("b", 64)
	digest := fmt.Sprintf("%x", sha256.Sum256([]byte(token)))
	expires := func(expiry time.Time) {
		t.Helper()
		_, err := db.Table("users").WhereEq("id", member.ID).Update(client.Context(), db.Values{
			"disabled_at": time.Now().UTC(), "password_setup_required": true,
			"setup_token_digest": digest, "setup_token_expires_at": expiry,
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	fields := map[string]string{"setupToken": token, "password": "synthetic-long-password", "passwordConfirmation": "synthetic-long-password"}
	local := client.NewBrowser().WithIP("127.0.0.1")
	expires(time.Now().UTC().Add(-time.Hour))
	local.PostJSON(endpoint, fields).AssertUnprocessable().AssertInvalid("setupToken").AssertGuest()
	expires(time.Now().UTC().Add(time.Hour))
	client.NewBrowser().WithIP("192.0.2.11").PostJSON(endpoint, fields).AssertNotFound()
	local.PostJSON(endpoint, fields).AssertRedirect("/visits").AssertAuthenticated()
	client.NewBrowser().WithIP("127.0.0.1").PostJSON(endpoint, fields).AssertUnprocessable().AssertInvalid("setupToken").AssertGuest()
	client.AssertDatabaseHas("users", db.Values{"id": member.ID, "setup_token_digest": nil, "setup_token_expires_at": nil, "disabled_at": nil})
}
