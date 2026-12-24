package patients

import (
	"context"
	"slices"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/web"
)

var schedulePageSizes = []int{5, 8}

type scheduleQuery struct {
	Day  string `json:"day"`
	Page int    `json:"page"`
	Size int    `json:"size"`
}

type scheduleEntry struct {
	ID        uuid.UUID `json:"id"`
	PatientID uuid.UUID `json:"patientId"`
	Patient   int64     `json:"patientNumber" db:"patient_number"`
	FirstName string    `json:"firstName"`
	LastName  string    `json:"lastName"`
	StartsAt  string    `json:"startsAt"`
	Status    string    `json:"status"`
}

type bookingCount struct {
	Day   string
	Count int
}

func schedule(request *web.Request) *web.Response {
	now := ClinicNow(request)
	today := now.Format(time.DateOnly)
	filters := scheduleQuery{Day: today, Page: 1, Size: schedulePageSizes[0]}
	if err := request.QueryInto(&filters); err != nil {
		return web.Fail(err)
	}
	day, err := time.Parse(time.DateOnly, filters.Day)
	if err != nil || day.Year() < 1 {
		return web.Abort(400)
	}
	if !slices.Contains(schedulePageSizes, filters.Size) {
		filters.Size = schedulePageSizes[0]
	}
	bookings := db.Table("patient_appointments").Join("patients", "patients.id", "=", "patient_appointments.patient_id").
		Where("patient_appointments.starts_at", ">=", filters.Day+"T00:00").Where("patient_appointments.starts_at", "<=", filters.Day+"T23:59")
	count, err := bookings.Count(request)
	if err != nil {
		return web.Fail(err)
	}
	filters.Page = min(max(filters.Page, 1), max(1, (count+filters.Size-1)/filters.Size))
	rows, err := bookings.Select("patient_appointments.id", "patient_appointments.patient_id", "patient_appointments.starts_at",
		"patient_appointments.status", "patients.first_name", "patients.last_name").SelectRaw("patients.number AS patient_number").
		OrderBy("patient_appointments.starts_at").OrderBy("patient_appointments.id").ForPage(filters.Page, filters.Size).Get[scheduleEntry](request)
	if err != nil {
		return web.Fail(err)
	}
	previousDay, nextDay := "", ""
	if previous := day.AddDate(0, 0, -1); previous.Year() >= 1 {
		previousDay = previous.Format(time.DateOnly)
	}
	if next := day.AddDate(0, 0, 1); next.Year() <= 9999 {
		nextDay = next.Format(time.DateOnly)
	}
	firstOfMonth := day.AddDate(0, 0, 1-day.Day())
	monthCounts, err := BookingCountsByDay(request, firstOfMonth, firstOfMonth.AddDate(0, 1, -1))
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/patients/schedule/page", inertia.Props{
		"rows": rows, "rowCount": count, "filters": filters, "today": today, "previousDay": previousDay, "nextDay": nextDay,
		"clinicTimezone": now.Location().String(), "monthCounts": monthCounts, "pageSizes": schedulePageSizes,
	})
}

func BookingCountsByDay(ctx context.Context, firstDay, lastDay time.Time) (map[string]int, error) {
	counts, err := db.Table("patient_appointments").
		Where("starts_at", ">=", firstDay.Format(time.DateOnly)+"T00:00").
		Where("starts_at", "<=", lastDay.Format(time.DateOnly)+"T23:59").
		WhereIn("status", []string{"scheduled", "checked_in"}).
		SelectRaw("substr(starts_at, 1, 10) AS day, COUNT(*) AS count").GroupBy("day").Get[bookingCount](ctx)
	if err != nil {
		return nil, err
	}
	byDay := make(map[string]int, len(counts))
	for _, entry := range counts {
		byDay[entry.Day] = entry.Count
	}
	return byDay, nil
}
