package users

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/console"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"
)

type StaffAccounts struct{ auth.ModelUsers[User] }

func (StaffAccounts) FindForLogin(ctx context.Context, email string) (*User, error) {
	user, err := model.Query[User]().WhereNull("disabled_at").WhereEq("password_setup_required", false).WhereIn("role", staffRoles).WhereEq("email", email).First(ctx)
	return auth.Found(&user, err)
}

func (accounts StaffAccounts) FindByEmail(ctx context.Context, email string) (*User, error) {
	return accounts.FindForLogin(ctx, email)
}

const generationKey = "staff.session_generation"

func EnsureStaffSession(request *web.Request, next web.Next) *web.Response {
	if user := CurrentUser(request); user != nil {
		generation, ok := request.Session().Value[string](generationKey)
		if !ok {
			generation = "0"
		}
		if !user.activeStaff() || generation != strconv.FormatInt(user.SessionGeneration, 10) {
			if err := auth.LogoutCurrentDevice(request); err != nil {
				return web.Fail(err)
			}
			inertia.ClearHistory(request)
		}
	}
	return next(request)
}

type StaffAccountCommand struct{ Action string }

func (command *StaffAccountCommand) Name() string { return "staff:" + command.Action }

func (command *StaffAccountCommand) Description() string {
	switch command.Action {
	case "disable":
		return "Disable a staff account and revoke its sessions"
	case "enable":
		return "Re-enable a disabled staff account without restoring its sessions"
	default:
		return "Revoke all staff sessions without changing the password"
	}
}

func (command *StaffAccountCommand) Run(ctx context.Context, terminal *console.Console) error {
	email, err := terminal.Ask(ctx, "Staff email", console.Required())
	if err != nil {
		return err
	}
	query := db.Table("users").WhereEq("email", strings.ToLower(strings.TrimSpace(email)))
	if err := changeStaffAccount(ctx, query, command.Action); err != nil {
		return err
	}
	terminal.Success("Staff account updated. Previous sessions no longer grant access.")
	return nil
}

var errStaffState = errors.New("No staff account found in the required state.")

func changeStaffAccount(ctx context.Context, query *db.Query, action string) error {
	values := revokedStaffCredentials()
	switch action {
	case "disable":
		query = query.WhereNull("disabled_at")
		values["disabled_at"] = time.Now().UTC()
	case "enable":
		query = query.WhereNotNull("disabled_at").WhereEq("password_setup_required", false).WhereIn("role", staffRoles)
		values["disabled_at"] = nil
	case "revoke-sessions":
	default:
		return errors.New("unknown staff account action")
	}
	count, err := query.Update(ctx, values)
	if err != nil {
		return err
	}
	if count != 1 {
		return errStaffState
	}
	return nil
}

func revokedStaffCredentials() db.Values {
	return db.Values{
		"session_generation": db.Raw("session_generation + 1"), "remember_token": nil, "updated_at": time.Now().UTC(),
		"recovery_token_digest": nil, "recovery_token_expires_at": nil,
	}
}
