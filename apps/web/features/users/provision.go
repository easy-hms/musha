package users

import (
	"context"
	"errors"
	"net/mail"
	"strings"

	"go.laravel.com/console"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"

	"app/features/clinic"
)

type ProvisionStaff struct{ Role string }

func (command *ProvisionStaff) Name() string { return "staff:add-" + command.Role }
func (command *ProvisionStaff) Description() string {
	return "Provision a " + command.Role + " account from the host console"
}

func (command *ProvisionStaff) Run(ctx context.Context, terminal *console.Console) error {
	if command.Role == Admin {
		if err := describeClinic(ctx, terminal); err != nil {
			return err
		}
	}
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

// describeClinic asks for the clinic's name and timezone on a terminal install, where the first admin skips the setup page.
func describeClinic(ctx context.Context, terminal *console.Console) error {
	installation, err := clinic.Load(ctx)
	if err != nil {
		return err
	}
	values := db.Values{}
	if installation.Name == nil {
		name, err := terminal.Ask(ctx, "Clinic name", console.Required(), console.Validate(func(name string) error {
			if strings.TrimSpace(name) == "" || len(name) > 100 {
				return errors.New("enter a clinic name of up to 100 characters")
			}
			return nil
		}))
		if err != nil {
			return err
		}
		values["name"] = strings.TrimSpace(name)
	}
	if installation.Timezone == nil {
		options := []console.Option{console.Required(), console.Placeholder("Africa/Harare"), console.Validate(func(zone string) error {
			if !clinic.ValidTimezone(zone) {
				return errors.New("enter an IANA timezone, such as Africa/Harare")
			}
			return nil
		})}
		if host := clinic.HostTimezone(); host != "" {
			options = append(options, console.Default(host))
		}
		zone, err := terminal.Ask(ctx, "Clinic timezone", options...)
		if err != nil {
			return err
		}
		values["timezone"] = zone
	}
	if len(values) == 0 {
		return nil
	}
	_, err = db.Table("clinic_installation").WhereEq("id", 1).Update(ctx, values)
	return err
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
