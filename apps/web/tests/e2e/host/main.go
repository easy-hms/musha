package main

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
	"uuid"

	laravel "go.laravel.com"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/patients"
	"app/features/users"
	"app/features/visits"
	"app/platform"
)

func main() {
	directory, err := os.Getwd()
	if err != nil || os.Getenv("APP_ENV") != "testing" ||
		!strings.HasPrefix(filepath.Base(directory), "case-") ||
		!strings.HasPrefix(filepath.Base(filepath.Dir(directory)), "easy-hms-musha-e2e-") ||
		os.Getenv("DATABASE_URL") != "sqlite:"+filepath.Join(directory, "clinic.sqlite") || os.Getenv("E2E_PASSWORD") == "" {
		fmt.Fprintln(os.Stderr, "The Playwright host requires an isolated synthetic test directory and database.")
		os.Exit(1)
	}
	options := platform.Options()
	at, err := time.Parse(time.RFC3339, os.Getenv("E2E_CLINIC_TIME"))
	if err != nil {
		fmt.Fprintln(os.Stderr, "Invalid E2E clinic time:", err)
		os.Exit(1)
	}
	location, err := time.LoadLocation(os.Getenv("TZ"))
	if err != nil {
		fmt.Fprintln(os.Stderr, "Invalid E2E clinic timezone:", err)
		os.Exit(1)
	}
	baseMiddleware := options.Middleware
	options.Middleware = func(middleware *laravel.Middleware, cfg *config.Config) {
		baseMiddleware(middleware, cfg)
		middleware.Web.Append(web.MiddlewareFunc(func(request *web.Request, next web.Next) *web.Response {
			return next(request.WithContext(patients.WithClinicTime(request, at.In(location))))
		}))
	}
	options.Seeders = []laravel.Seeder{
		{Name: "playwright", Run: seed, WithoutEvents: true},
		{Name: "demo", Run: func(ctx context.Context) error {
			return seedDemo(patients.WithClinicTime(ctx, at.In(location)), at.In(location))
		}, WithoutEvents: true},
	}
	laravel.Run(options)
}

func seedDemo(ctx context.Context, now time.Time) error {
	operator, err := db.Table("users").WhereEq("email", "staff@clinic.example.test").Value[uuid.UUID](ctx, "id")
	if err != nil {
		return err
	}
	for _, patient := range []struct{ name, outcome string }{
		{"Booked", "appointment"}, {"Checked In", "visit"}, {"Returning", "record"},
	} {
		identifier := uuid.NewV7()
		err := db.Table("patients").Insert(ctx, db.Values{
			"id": identifier, "number": clinic.NextNumber("patients"), "first_name": "Synthetic", "last_name": patient.name, "birth_date": "1988-07-12",
		})
		if err != nil {
			return err
		}
		switch patient.outcome {
		case "appointment":
			err = db.Table("patient_appointments").Insert(ctx, db.Values{
				"id": uuid.NewV7(), "patient_id": identifier, "starts_at": now.Format(time.DateOnly) + "T15:00",
				"scheduled_by": operator, "created_at": now.UTC(),
			})
		case "visit":
			_, err = visits.CheckInPatient(ctx, identifier, operator)
		}
		if err != nil {
			return err
		}
	}
	return nil
}

func seed(ctx context.Context) error {
	password, err := hash.Make(ctx, os.Getenv("E2E_PASSWORD"))
	if err != nil {
		return err
	}
	if _, err := db.Table("clinic_installation").WhereEq("id", 1).Update(ctx, db.Values{"timezone": os.Getenv("TZ")}); err != nil {
		return err
	}
	var operatorID uuid.UUID
	for _, role := range []string{users.Staff, users.Clinician, users.Admin} {
		user := users.User{Name: "Synthetic " + role, Email: role + "@clinic.example.test", Password: password, Role: role}
		if err := model.Create(ctx, &user); err != nil {
			return err
		}
		if role == users.Staff {
			operatorID = user.ID
		}
	}
	if err := db.Table("dispensing_frames").Insert(ctx, db.Values{
		"id": uuid.NewV7(), "code": "TEST-FRAME", "name": "Synthetic Frame", "currency": "EUR", "price_minor": 4000, "on_hand": 1,
	}); err != nil {
		return err
	}
	if err := db.Table("dispensing_lens_packages").Insert(ctx, db.Values{
		"id": uuid.NewV7(), "code": "TEST-LENS", "name": "Synthetic Lenses", "currency": "EUR", "price_minor": 6000,
	}); err != nil {
		return err
	}
	patientID := uuid.NewV7()
	err = db.Table("patients").Insert(ctx, db.Values{
		"id": patientID, "number": clinic.NextNumber("patients"), "first_name": "Synthetic", "last_name": "Booking", "birth_date": "1990-01-01",
	})
	if err != nil {
		return err
	}
	day, err := time.Parse(time.DateOnly, os.Getenv("E2E_OVERDUE_BOOKING_DAY"))
	if err != nil {
		return err
	}
	return db.Table("patient_appointments").Insert(ctx, db.Values{
		"id": uuid.NewV7(), "patient_id": patientID, "starts_at": day.Format(time.DateOnly) + "T12:00",
		"scheduled_by": operatorID, "created_at": day.AddDate(0, 0, -1),
	})
}
