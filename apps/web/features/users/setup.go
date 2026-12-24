package users

import (
	"context"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"net"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/routing"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/clinic"
)

func RegisterSetup(router *routing.Router, token string) {
	if decoded, err := hex.DecodeString(token); err != nil || len(decoded) != 32 {
		return
	}
	router.Get("/setup", showSetup)
	router.Post("/setup", func(request *web.Request) *web.Response { return storeSetup(request, token) })
}

func localSetupRequest(request *web.Request) bool {
	peer, _, err := net.SplitHostPort(request.RemoteAddr)
	if err != nil || peer != "127.0.0.1" {
		return false
	}
	host, _, err := net.SplitHostPort(request.Host)
	if err != nil {
		host = request.Host
	}
	return host == "127.0.0.1"
}

func setupComplete(ctx context.Context) (bool, error) {
	return db.Table("users").Exists(ctx)
}

func showSetup(request *web.Request) *web.Response {
	if !localSetupRequest(request) {
		return web.Abort(404)
	}
	complete, err := setupComplete(request)
	if err != nil {
		return web.Fail(err)
	}
	if complete {
		return web.RedirectRoute("login")
	}
	return inertia.Render("features/users/setup/page", inertia.Props{"hostTimezone": clinic.HostTimezone()}).WithHeader("Referrer-Policy", "no-referrer")
}

type setupInput struct {
	ClinicName   string `json:"clinicName"`
	Timezone     string `json:"timezone"`
	Name         string `json:"name"`
	Email        string `json:"email" transform:"lowercase"`
	Password     string `json:"password"`
	Confirmation string `json:"passwordConfirmation"`
	Token        string `json:"setupToken"`
}

func (input *setupInput) Rules() validation.Rules {
	return validation.For(input,
		rule.Field(&input.ClinicName, rule.Required, rule.Max(100)), rule.Field(&input.Timezone, rule.Required, rule.Max(64)),
		rule.Field(&input.Name, rule.Required, rule.Max(120)),
		rule.Field(&input.Email, rule.Required, rule.Email, rule.Max(254)),
		rule.Field(&input.Password, rule.Required), rule.Field(&input.Confirmation, rule.Required))
}

var errSetupComplete = errors.New("clinic setup is already complete")

func storeSetup(request *web.Request, token string) *web.Response {
	if !localSetupRequest(request) {
		return web.Abort(404)
	}
	complete, err := setupComplete(request)
	if err != nil {
		return web.Fail(err)
	}
	if complete {
		return web.Abort(404)
	}
	input, err := request.Bind[setupInput]()
	if err != nil {
		return web.Fail(err)
	}
	if subtle.ConstantTimeCompare([]byte(input.Token), []byte(token)) != 1 {
		return web.Abort(404)
	}
	input, err = request.Validate[setupInput]()
	if err != nil {
		return web.Fail(err)
	}
	clinicName, name := strings.TrimSpace(input.ClinicName), strings.TrimSpace(input.Name)
	if clinicName == "" {
		return web.Invalid("clinicName", "Enter your clinic name.")
	}
	if !clinic.ValidTimezone(input.Timezone) {
		return web.Invalid("timezone", "Choose the clinic's timezone.")
	}
	if name == "" {
		return web.Invalid("name", "Enter your name.")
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
	user := User{Name: name, Email: input.Email, Role: Admin, Password: encoded}
	err = db.Transaction(request, func(ctx context.Context) error {
		complete, err := setupComplete(ctx)
		if err != nil {
			return err
		}
		if complete {
			return errSetupComplete
		}
		if err := model.Create(ctx, &user); err != nil {
			return err
		}
		_, err = db.Table("clinic_installation").WhereEq("id", 1).Update(ctx, db.Values{"name": clinicName, "timezone": input.Timezone})
		return err
	})
	if errors.Is(err, errSetupComplete) {
		return web.Abort(404)
	}
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Login(request, &user, false); err != nil {
		return web.Fail(err)
	}
	request.Session().Put(generationKey, "0")
	inertia.Flash(request, "notice", "Your clinic is ready. Add staff individually or import a CSV roster.")
	return web.RedirectRoute("administration.staff.index")
}
