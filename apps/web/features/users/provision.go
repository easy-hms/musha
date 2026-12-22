package users

import (
	"context"
	"errors"
	"net/mail"
	"strings"

	"go.laravel.com/console"
	"go.laravel.com/hash"
	"go.laravel.com/model"
)

type ProvisionStaff struct{ Role string }

func (command *ProvisionStaff) Name() string { return "staff:add-" + command.Role }
func (command *ProvisionStaff) Description() string {
	return "Provision a " + command.Role + " account from the host console"
}

func (command *ProvisionStaff) Run(ctx context.Context, terminal *console.Console) error {
	name, err := terminal.Ask(ctx, "Staff name", console.Required())
	if err != nil {
		return err
	}
	address, err := terminal.Ask(ctx, "Staff email", console.Required())
	if err != nil {
		return err
	}
	address = strings.ToLower(strings.TrimSpace(address))
	parsed, err := mail.ParseAddress(address)
	if strings.TrimSpace(name) == "" || err != nil || parsed.Address != address || len(address) > 254 {
		return errors.New("enter a staff name and a valid email address")
	}
	password, err := confirmedStaffPassword(ctx, terminal)
	if err != nil {
		return err
	}
	encoded, err := hash.Make(ctx, password)
	if err != nil {
		return err
	}
	user := User{Name: strings.TrimSpace(name), Email: address, Password: encoded, Role: command.Role}
	if err := model.Create(ctx, &user); err != nil {
		return err
	}
	terminal.Success("Staff account created.")
	return nil
}

func confirmedStaffPassword(ctx context.Context, terminal *console.Console) (string, error) {
	password, err := terminal.Secret(ctx, "Choose a password (12–72 bytes)", console.Required())
	if err != nil {
		return "", err
	}
	if len(password) < 12 || len(password) > 72 {
		return "", errors.New("password must be 12–72 bytes")
	}
	confirmation, err := terminal.Secret(ctx, "Repeat the password", console.Required())
	if err != nil {
		return "", err
	}
	if password != confirmation {
		return "", errors.New("passwords do not match")
	}
	return password, nil
}
