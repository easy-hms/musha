package users

import (
	"errors"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/inertia"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/clinic"
)

type directoryAccount struct {
	ID                    uuid.UUID  `json:"id"`
	Name                  string     `json:"name"`
	Email                 string     `json:"email"`
	Role                  string     `json:"role"`
	DisabledAt            *time.Time `json:"disabledAt"`
	PasswordSetupRequired bool       `json:"passwordSetupRequired"`
}

type staffInput struct {
	Name     string `json:"name"`
	Email    string `json:"email" transform:"lowercase"`
	Role     string `json:"role"`
	Password string `json:"password"`
}

func (input *staffInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Name, rule.Required, rule.Max(120)),
		rule.Field(&input.Email, rule.Required, rule.Email, rule.Max(254)),
		rule.Field(&input.Role, rule.Required, rule.In(Staff, Clinician)), rule.Field(&input.Password, rule.Required))
}

type accessInput struct {
	Action string `json:"action"`
}

func (input *accessInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Action, rule.Required, rule.In("enable", "disable", "revoke-sessions")))
}

func indexStaff(request *web.Request) *web.Response {
	accounts, err := db.Table("users").WhereIn("role", []string{Staff, Clinician}).
		Select("id", "name", "email", "role", "disabled_at", "password_setup_required").OrderBy("name").OrderBy("id").Get[directoryAccount](request)
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/users/administration/page", inertia.Props{"accounts": accounts})
}

func storeStaff(request *web.Request) *web.Response {
	input, err := request.Validate[staffInput]()
	if err != nil {
		return web.Fail(err)
	}
	name := strings.TrimSpace(input.Name)
	if name == "" {
		return web.Invalid("name", "Enter a staff name.")
	}
	if len(input.Password) < 12 || len(input.Password) > 72 {
		return web.Invalid("password", "Use a password between 12 and 72 bytes.")
	}
	encoded, err := hash.Make(request, input.Password)
	if err != nil {
		return web.Fail(err)
	}
	now := time.Now().UTC()
	count, err := db.Table("users").InsertOrIgnore(request, db.Values{
		"id": uuid.NewV7(), "name": name, "email": input.Email, "password": encoded, "role": input.Role, "created_at": now, "updated_at": now,
	})
	if err != nil {
		return web.Fail(err)
	}
	if count != 1 {
		return web.Invalid("email", "An account already uses this email.")
	}
	inertia.Flash(request, "notice", "Staff account created.")
	return web.RedirectRoute("administration.staff.index")
}

func updateStaffAccess(request *web.Request) *web.Response {
	identifier, err := clinic.PathID(request, "staff")
	if err != nil {
		return web.Fail(err)
	}
	input, err := request.Validate[accessInput]()
	if err != nil {
		return web.Fail(err)
	}
	query := db.Table("users").WhereEq("id", identifier).WhereIn("role", []string{Staff, Clinician})
	if err := changeStaffAccount(request, query, input.Action); err != nil {
		if errors.Is(err, errStaffState) {
			return web.Invalid("action", err.Error())
		}
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", "Staff access updated. Previous sessions no longer grant access.")
	return web.RedirectRoute("administration.staff.index")
}
