package users

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	"go.laravel.com/console"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/features/clinic"
)

const recoveryLifetime = 30 * time.Minute

func recoverableStaff() *db.Query {
	return db.Table("users").WhereIn("role", []string{Staff, Clinician}).WhereNull("disabled_at").WhereEq("password_setup_required", false)
}

func issueStaffRecovery(request *web.Request) *web.Response {
	if !request.IsSecure() && !localSetupRequest(request) {
		return web.Abort(404)
	}
	identifier, err := clinic.PathID(request, "staff")
	if err != nil {
		return web.Abort(404)
	}
	var secret [32]byte
	if _, err := rand.Read(secret[:]); err != nil {
		return web.Fail(err)
	}
	token := hex.EncodeToString(secret[:])
	var name string
	err = db.TransactionWithAttempts(request, 3, func(ctx context.Context) error {
		account := recoverableStaff().WhereEq("id", identifier)
		count, err := account.Update(ctx, db.Values{
			"recovery_token_digest": setupDigest(token), "recovery_token_expires_at": time.Now().UTC().Add(recoveryLifetime),
		})
		if err != nil {
			return err
		}
		if count != 1 {
			return sql.ErrNoRows
		}
		name, err = account.Value[string](ctx, "name")
		return err
	})
	if errors.Is(err, sql.ErrNoRows) {
		return web.Abort(404)
	}
	if err != nil {
		return web.Fail(err)
	}
	return web.JSON(map[string]any{"links": []staffSetupLink{{ID: identifier, Name: name, Token: token}}}).WithHeader("Cache-Control", "no-store")
}

func showStaffRecovery(request *web.Request) *web.Response {
	if !request.IsSecure() && !localSetupRequest(request) {
		return web.Abort(404)
	}
	return inertia.Render("features/users/setup/page", inertia.Props{
		"staffRecovery": true, "recoveryBlocked": CurrentUser(request) != nil,
	}).WithHeader("Referrer-Policy", "no-referrer")
}

func finishStaffRecovery(request *web.Request) *web.Response {
	if !request.IsSecure() && !localSetupRequest(request) {
		return web.Abort(404)
	}
	input, err := request.Bind[struct {
		Password     string `json:"password"`
		Confirmation string `json:"passwordConfirmation"`
		Token        string `json:"setupToken"`
	}]()
	if err != nil {
		return web.Fail(err)
	}
	invalid := web.Invalid("setupToken", "This reset link is invalid, expired, or already used. Ask your clinic administrator for another.")
	if decoded, err := hex.DecodeString(input.Token); err != nil || len(decoded) != 32 {
		return invalid
	}
	if len(input.Password) < 12 || len(input.Password) > 72 {
		return web.Invalid("password", "Use a password between 12 and 72 bytes.")
	}
	if input.Password != input.Confirmation {
		return web.Invalid("passwordConfirmation", "The passwords do not match.")
	}
	matching := recoverableStaff().WhereEq("recovery_token_digest", setupDigest(input.Token))
	valid, err := matching.Where("recovery_token_expires_at", ">", time.Now().UTC()).Exists(request)
	if err != nil {
		return web.Fail(err)
	}
	if !valid {
		return invalid
	}
	values, err := staffPasswordValues(request, input.Password)
	if err != nil {
		return web.Fail(err)
	}
	if err := updateStaffPassword(request, matching.Where("recovery_token_expires_at", ">", time.Now().UTC()), values); err != nil {
		if errors.Is(err, errStaffState) {
			return invalid
		}
		return web.Fail(err)
	}
	inertia.ClearHistory(request)
	inertia.Flash(request, "notice", "Password reset. Sign in with your new password.")
	return inertia.Location("/login")
}

func staffPasswordValues(ctx context.Context, password string) (db.Values, error) {
	encoded, err := hash.Make(ctx, password)
	if err != nil {
		return nil, err
	}
	values := revokedStaffCredentials()
	values["password"] = encoded
	return values, nil
}

func updateStaffPassword(ctx context.Context, target *db.Query, values db.Values) error {
	count, err := target.Update(ctx, values)
	if err == nil && count != 1 {
		return errStaffState
	}
	return err
}

type ResetStaffPassword struct{}

func (*ResetStaffPassword) Name() string { return "staff:reset-password" }
func (*ResetStaffPassword) Description() string {
	return "Reset an existing clinic account password and revoke its sessions from the host"
}

func (*ResetStaffPassword) Run(ctx context.Context, terminal *console.Console) error {
	email, err := terminal.Ask(ctx, "Staff email", console.Required())
	if err != nil {
		return err
	}
	password, err := confirmedStaffPassword(ctx, terminal)
	if err != nil {
		return err
	}
	account := db.Table("users").WhereEq("email", strings.ToLower(strings.TrimSpace(email))).
		WhereIn("role", staffRoles).WhereEq("password_setup_required", false)
	values, err := staffPasswordValues(ctx, password)
	if err != nil {
		return err
	}
	if err := updateStaffPassword(ctx, account, values); err != nil {
		return err
	}
	terminal.Success("Password reset. Previous sessions no longer grant access.")
	return nil
}
