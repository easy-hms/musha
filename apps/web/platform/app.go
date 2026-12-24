package platform

import (
	"database/sql"
	"errors"
	"os"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/db/sqlite"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/database/migrations"
	"app/database/schema"
	"app/database/seeders"
	"app/features/dispensing"
	"app/features/users"
)

func Options() laravel.Options {
	return laravel.Options{
		Routes: laravel.Routes{
			Web:    webRoutes,
			API:    apiRoutes,
			Health: "/up",
		},
		Middleware: func(m *laravel.Middleware, cfg *config.Config) {
			if os.Getenv("EASY_HMS_LOCAL_TRUST_LOOPBACK_PROXY") == "true" {
				m.Proxies = []string{"127.0.0.1"}
			}
			m.Web.Append(web.MiddlewareFunc(privateResponses))
			m.Web.Append(auth.Session[users.User]{})
			m.Web.Append(web.MiddlewareFunc(users.EnsureStaffSession))

			m.Web.Append(inertia.Middleware{
				Share:          share,
				ErrorPage:      "ui/error",
				EncryptHistory: true,
			})
		},
		Views: views,
		Errors: web.Errors{DontFlash: []string{
			"insuranceMemberId", "insurancePolicyholder", "referralReason",
			"chiefComplaint", "historyNotes", "ocularHistory", "medicalHistory", "familyOcularHistory",
			"medications", "allergies", "visualNeeds", "assessment", "plan", "advice", "recallDate", "readings",
			"binocular", "ocular",
			"patientName",
			"instructions", "right", "left",
			"fitting", "note", "password", "passwordConfirmation", "setupToken",
		}},

		Drivers:    []db.Driver{sqlite.Driver},
		Migrations: migrations.All,
		Schema:     schema.Dumps,
		Seeders:    seeders.All,
		Users:      []laravel.UserProvider{laravel.Users[users.User](users.StaffAccounts{})},

		Commands: []laravel.Command{
			&inspire{}, &users.ProvisionStaff{Role: users.Clinician}, &users.ProvisionStaff{Role: users.Admin}, &dispensing.AddCatalogItem{},
			&users.StaffAccountCommand{Action: "disable"}, &users.StaffAccountCommand{Action: "enable"},
			&users.StaffAccountCommand{Action: "revoke-sessions"},
			&users.ResetStaffPassword{},
			&clinicBackup{}, &lanConfigure{},
		},
		Schedule:  scheduleCommands,
		Listeners: []laravel.Listener{laravel.Listen(handleExample)},
	}
}

func share(r *web.Request) (inertia.Props, error) {
	props := inertia.Props{
		"name":   config.From(r).App.Name,
		"status": r.Session().Get("status"),
	}
	clinic, err := db.Table("clinic_installation").WhereEq("id", 1).Value[string](r, "name")
	if err == nil {
		props["name"], props["clinicName"] = clinic, clinic
	} else if !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}
	if user := users.CurrentUser(r); user != nil {
		props["staffName"] = user.Name
		props["staffRole"] = user.Role
	}
	return props, nil
}

func privateResponses(request *web.Request, next web.Next) *web.Response {
	return next(request).WithHeader("Cache-Control", "no-store")
}
