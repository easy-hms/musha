// Package clinic holds the clinic's identity and timezone, which every record and local time depends on.
package clinic

import (
	"context"
	"database/sql"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"time"
	// Windows hosts have no zone database, so the binary carries its own.
	_ "time/tzdata"

	"go.laravel.com/db"
	"go.laravel.com/web"
)

type Installation struct {
	ClinicID string  `json:"clinicId" db:"clinic_id"`
	Name     *string `json:"name"`
	Timezone *string `json:"timezone"`
}

type installationKey struct{}

func Load(ctx context.Context) (Installation, error) {
	if installation, loaded := ctx.Value(installationKey{}).(Installation); loaded {
		return installation, nil
	}
	installation, err := db.Table("clinic_installation").WhereEq("id", 1).Select("clinic_id", "name", "timezone").First[Installation](ctx)
	if errors.Is(err, sql.ErrNoRows) {
		return Installation{}, errors.New("the clinic installation row is missing; recreate the database with migrate:fresh")
	}
	return installation, err
}

// Middleware loads the installation once, so each request reads one clinic timezone however often it asks.
func Middleware(request *web.Request, next web.Next) *web.Response {
	installation, err := Load(request)
	if err != nil {
		return web.Fail(err)
	}
	return next(request.WithContext(context.WithValue(request, installationKey{}, installation)))
}

// Location returns the clinic's timezone, or the host's until the clinic chooses one.
func Location(ctx context.Context) *time.Location {
	installation, err := Load(ctx)
	if err != nil || installation.Timezone == nil {
		return time.Local
	}
	location, err := time.LoadLocation(*installation.Timezone)
	if err != nil {
		return time.Local
	}
	return location
}

func ValidTimezone(name string) bool {
	if name == "" || name == "Local" {
		return false
	}
	_, err := time.LoadLocation(name)
	return err == nil
}

func SetTimezone(ctx context.Context, name string) error {
	if !ValidTimezone(name) {
		return errors.New("enter an IANA timezone, such as Africa/Harare")
	}
	_, err := db.Table("clinic_installation").WhereEq("id", 1).Update(ctx, db.Values{"timezone": name})
	return err
}

// HostTimezone names the host's IANA timezone when the operating system reveals it, to suggest at setup.
func HostTimezone() string {
	if name := os.Getenv("TZ"); ValidTimezone(name) {
		return name
	}
	target, err := filepath.EvalSymlinks("/etc/localtime")
	if _, zone, found := strings.Cut(target, "zoneinfo/"); err == nil && found && ValidTimezone(zone) {
		return zone
	}
	return ""
}

// DayRange returns the UTC instants that bound a clinic calendar day, for querying stored times.
func DayRange(ctx context.Context, day string) (time.Time, time.Time, error) {
	start, err := time.ParseInLocation(time.DateOnly, day, Location(ctx))
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	return start.UTC(), start.AddDate(0, 0, 1).UTC(), nil
}

const minuteLayout = "2006-01-02T15:04"

// Minute formats a stored instant as clinic wall time, to the minute.
func Minute(ctx context.Context, at *time.Time) *string {
	if at == nil {
		return nil
	}
	local := at.In(Location(ctx)).Format(minuteLayout)
	return &local
}
