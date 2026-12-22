package main

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/features/patients"
	"app/features/users"
	"app/platform"
)

func main() {
	directory, err := os.Getwd()
	if err != nil || os.Getenv("APP_ENV") != "testing" ||
		!strings.HasPrefix(filepath.Base(directory), "case-") ||
		!strings.HasPrefix(filepath.Base(filepath.Dir(directory)), "lara-lan-e2e-") ||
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
	options.Seeders = []laravel.Seeder{{Name: "playwright", Run: seed, WithoutEvents: true}}
	laravel.Run(options)
}

func seed(ctx context.Context) error {
	password, err := hash.Make(ctx, os.Getenv("E2E_PASSWORD"))
	if err != nil {
		return err
	}
	var operatorID int64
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
		"code": "TEST-FRAME", "name": "Synthetic Frame", "currency": "EUR", "price_minor": 4000, "on_hand": 1,
	}); err != nil {
		return err
	}
	if err := db.Table("dispensing_lens_packages").Insert(ctx, db.Values{
		"code": "TEST-LENS", "name": "Synthetic Lenses", "currency": "EUR", "price_minor": 6000,
	}); err != nil {
		return err
	}
	patientID, err := db.Table("patients").InsertGetID(ctx, db.Values{
		"first_name": "Synthetic", "last_name": "Booking", "birth_date": "1990-01-01",
	})
	if err != nil {
		return err
	}
	day, err := time.Parse(time.DateOnly, os.Getenv("E2E_OVERDUE_BOOKING_DAY"))
	if err != nil {
		return err
	}
	return db.Table("patient_appointments").Insert(ctx, db.Values{
		"patient_id": patientID, "starts_at": day.Format(time.DateOnly) + "T12:00",
		"scheduled_by": operatorID, "created_at": day.AddDate(0, 0, -1),
	})
}
