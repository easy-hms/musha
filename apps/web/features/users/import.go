package users

import (
	"context"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"net/mail"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/inertia"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/clinic"
)

const maxStaffCSVBytes = 128 << 10
const maxStaffCSVRows = 100

type importedStaff struct {
	Name, Email, Role string
	Line              int
}

type staffImportError string

func (err staffImportError) Error() string { return string(err) }

func storeStaffImport(request *web.Request) *web.Response {
	input, err := request.Bind[struct {
		CSV *web.Upload `json:"csv"`
	}]()
	if err != nil {
		return web.Fail(err)
	}
	if input.CSV == nil || input.CSV.Size < 1 || input.CSV.Size > maxStaffCSVBytes {
		return web.Invalid("csv", "Choose a UTF-8 CSV file up to 128 KB.")
	}
	file, err := input.CSV.Open()
	if err != nil {
		return web.Fail(err)
	}
	defer file.Close()
	content, err := io.ReadAll(io.LimitReader(file, maxStaffCSVBytes+1))
	if err != nil {
		return web.Fail(err)
	}
	if len(content) > maxStaffCSVBytes || !utf8.Valid(content) {
		return web.Invalid("csv", "Choose a UTF-8 CSV file up to 128 KB.")
	}
	people, err := parseStaffCSV(string(content))
	if err != nil {
		return web.Invalid("csv", err.Error())
	}
	now := time.Now().UTC()
	identifiers := make([]uuid.UUID, 0, len(people))
	err = db.Transaction(request, func(ctx context.Context) error {
		for _, person := range people {
			exists, err := db.Table("users").WhereRaw("lower(email) = ?", person.Email).Exists(ctx)
			if err != nil {
				return err
			}
			if exists {
				return staffImportError(fmt.Sprintf("Line %d: an account already uses this email. No accounts were imported.", person.Line))
			}
			identifier := uuid.NewV7()
			err = db.Table("users").Insert(ctx, db.Values{
				"id": identifier, "name": person.Name, "email": person.Email, "role": person.Role, "password": "!",
				"disabled_at": now, "password_setup_required": true, "created_at": now, "updated_at": now,
			})
			if err != nil {
				return err
			}
			identifiers = append(identifiers, identifier)
		}
		return nil
	})
	var invalid staffImportError
	if errors.As(err, &invalid) {
		return web.Invalid("csv", invalid.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", fmt.Sprintf("Imported %d staff account(s). Share setup links to activate them.", len(people)))
	inertia.Flash(request, "importedStaffIds", identifiers)
	return web.RedirectRoute("administration.staff.index")
}

func parseStaffCSV(content string) ([]importedStaff, error) {
	reader := csv.NewReader(strings.NewReader(strings.TrimPrefix(content, "\uFEFF")))
	reader.FieldsPerRecord = 3
	header, err := reader.Read()
	if err != nil || !slices.Equal(header, []string{"name", "email", "role"}) {
		return nil, errors.New("Use the exact header name,email,role. Do not include passwords.")
	}
	seen := map[string]bool{}
	var people []importedStaff
	for {
		values, err := reader.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			var parseError *csv.ParseError
			if errors.As(err, &parseError) {
				return nil, fmt.Errorf("Line %d: expected three valid CSV fields", parseError.StartLine)
			}
			return nil, err
		}
		line, _ := reader.FieldPos(0)
		if len(people) == maxStaffCSVRows {
			return nil, fmt.Errorf("Import up to %d accounts at a time", maxStaffCSVRows)
		}
		person := importedStaff{
			Name: strings.TrimSpace(values[0]), Email: strings.ToLower(strings.TrimSpace(values[1])),
			Role: strings.ToLower(strings.TrimSpace(values[2])), Line: line,
		}
		if person.Name == "" || utf8.RuneCountInString(person.Name) > 120 || strings.ContainsAny(person.Name, "\r\n\x00") {
			return nil, fmt.Errorf("Line %d: enter a name of 1–120 characters", line)
		}
		address, err := mail.ParseAddress(person.Email)
		if err != nil || address.Address != person.Email || len(person.Email) > 254 {
			return nil, fmt.Errorf("Line %d: enter a valid email address", line)
		}
		if person.Role != Staff && person.Role != Clinician {
			return nil, fmt.Errorf("Line %d: role must be staff or clinician", line)
		}
		if seen[person.Email] {
			return nil, fmt.Errorf("Line %d: the email appears more than once in the CSV", line)
		}
		seen[person.Email] = true
		people = append(people, person)
	}
	if len(people) == 0 {
		return nil, errors.New("Add at least one staff row below the header")
	}
	return people, nil
}

type activationInput struct {
	Password     string `json:"password"`
	Confirmation string `json:"passwordConfirmation"`
}

func (input *activationInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Password, rule.Required), rule.Field(&input.Confirmation, rule.Required))
}

func activateImportedStaff(request *web.Request) *web.Response {
	identifier, err := clinic.PathID(request, "staff")
	if err != nil {
		return web.Fail(err)
	}
	input, err := request.Validate[activationInput]()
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
	count, err := db.Table("users").WhereEq("id", identifier).WhereIn("role", []string{Staff, Clinician}).
		WhereEq("password_setup_required", true).WhereNotNull("disabled_at").Update(request, db.Values{
		"password": encoded, "password_setup_required": false, "disabled_at": nil,
		"setup_token_digest": nil, "setup_token_expires_at": nil,
		"session_generation": db.Raw("session_generation + 1"), "remember_token": nil, "updated_at": time.Now().UTC(),
	})
	if err != nil {
		return web.Fail(err)
	}
	if count != 1 {
		return web.Invalid("activation", "Only an imported account awaiting setup can be activated here.")
	}
	inertia.Flash(request, "notice", "Account activated. Share the initial password privately with the account holder.")
	return web.RedirectRoute("administration.staff.index")
}
