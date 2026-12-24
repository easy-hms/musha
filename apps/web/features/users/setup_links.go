package users

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"strconv"
	"time"
	"uuid"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"
)

const setupLinkLifetime = 48 * time.Hour

type staffSetupLink struct {
	ID    uuid.UUID `json:"id"`
	Name  string    `json:"name"`
	Token string    `json:"token"`
}

func setupDigest(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func pendingStaff() *db.Query {
	return db.Table("users").WhereIn("role", []string{Staff, Clinician}).
		WhereEq("password_setup_required", true).WhereNotNull("disabled_at")
}

func issueStaffSetupLinks(request *web.Request) *web.Response {
	if !request.IsSecure() && !localSetupRequest(request) {
		return web.Invalid("ids", "Open Staff accounts through clinic HTTPS or on the host to generate setup links.")
	}
	input, err := request.Bind[struct {
		IDs []uuid.UUID `json:"ids"`
	}]()
	if err != nil {
		return web.Fail(err)
	}
	if len(input.IDs) == 0 || len(input.IDs) > maxStaffCSVRows {
		return web.Invalid("ids", "Select between 1 and 100 pending accounts.")
	}
	var links []staffSetupLink
	expires := time.Now().UTC().Add(setupLinkLifetime)
	err = db.Transaction(request, func(ctx context.Context) error {
		seen := map[uuid.UUID]bool{}
		for _, identifier := range input.IDs {
			if seen[identifier] {
				continue
			}
			seen[identifier] = true
			name, err := pendingStaff().WhereEq("id", identifier).Value[string](ctx, "name")
			if err != nil {
				return err
			}
			var secret [32]byte
			if _, err := rand.Read(secret[:]); err != nil {
				return err
			}
			token := hex.EncodeToString(secret[:])
			_, err = pendingStaff().WhereEq("id", identifier).Update(ctx, db.Values{
				"setup_token_digest": setupDigest(token), "setup_token_expires_at": expires,
			})
			if err != nil {
				return err
			}
			links = append(links, staffSetupLink{ID: identifier, Name: name, Token: token})
		}
		return nil
	})
	if errors.Is(err, sql.ErrNoRows) {
		return web.Invalid("ids", "One of these accounts no longer needs setup. Refresh the staff table.")
	}
	if err != nil {
		return web.Fail(err)
	}
	return web.JSON(map[string]any{"links": links}).WithHeader("Cache-Control", "no-store")
}

func showStaffSetup(request *web.Request) *web.Response {
	if !request.IsSecure() && !localSetupRequest(request) {
		return web.Abort(404)
	}
	return inertia.Render("features/users/setup/page", inertia.Props{"staffSetup": true}).WithHeader("Referrer-Policy", "no-referrer")
}

func finishStaffSetup(request *web.Request) *web.Response {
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
	if decoded, err := hex.DecodeString(input.Token); err != nil || len(decoded) != 32 {
		return web.Invalid("setupToken", "This setup link is invalid. Ask the clinic administrator for another.")
	}
	matching := pendingStaff().WhereEq("setup_token_digest", setupDigest(input.Token))
	identifier, err := matching.Where("setup_token_expires_at", ">", time.Now().UTC()).Value[uuid.UUID](request, "id")
	if errors.Is(err, sql.ErrNoRows) {
		return web.Invalid("setupToken", "This setup link has expired or been used. Ask the clinic administrator for another.")
	}
	if err != nil {
		return web.Fail(err)
	}
	if len(input.Password) < 12 || len(input.Password) > 72 {
		return web.Invalid("password", "Use a password between 12 and 72 bytes.")
	}
	if input.Password != input.Confirmation {
		return web.Invalid("passwordConfirmation", "The passwords do not match.")
	}
	encoded, err := hash.Make(request, input.Password)
	if err != nil {
		return web.Fail(err)
	}
	count, err := matching.WhereEq("id", identifier).Where("setup_token_expires_at", ">", time.Now().UTC()).Update(request, db.Values{
		"password": encoded, "password_setup_required": false, "disabled_at": nil,
		"setup_token_digest": nil, "setup_token_expires_at": nil, "updated_at": time.Now().UTC(),
		"session_generation": db.Raw("session_generation + 1"), "remember_token": nil,
	})
	if err != nil {
		return web.Fail(err)
	}
	if count != 1 {
		return web.Invalid("setupToken", "This setup link has expired or been used. Ask the clinic administrator for another.")
	}
	user, err := model.Find[User](request, identifier)
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Login(request, &user, false); err != nil {
		return web.Fail(err)
	}
	request.Session().Put(generationKey, strconv.FormatInt(user.SessionGeneration, 10))
	return web.RedirectRoute("dashboard")
}
