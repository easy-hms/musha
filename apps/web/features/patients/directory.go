package patients

import (
	"context"
	"strconv"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"
)

type directoryQuery struct {
	Page          int     `json:"page"`
	Size          int     `json:"size"`
	Sort          string  `json:"sort"`
	Desc          bool    `json:"desc"`
	Status        string  `json:"status"`
	Search        *string `json:"search"`
	Number        *string `json:"number"`
	BirthDate     *string `json:"birthDate"`
	LastVisitFrom *string `json:"lastVisitFrom"`
	LastVisitTo   *string `json:"lastVisitTo"`
}

func (query *directoryQuery) Rules() validation.Rules {
	return validation.For(query,
		rule.Field(&query.Page, rule.Required, rule.Min(1), rule.Max(100000)),
		rule.Field(&query.Size, rule.Required, rule.In(10, 25, 50)),
		rule.Field(&query.Sort, rule.Required, rule.In("number", "name", "birthDate", "lastVisit")),
		rule.Field(&query.Status, rule.Required, rule.In("all", "new", "checked_in", "seen", "archived")),
		rule.Field(&query.Search, rule.Max(100)),
		rule.Field(&query.Number, rule.Max(19)),
		rule.Field(&query.BirthDate, rule.Max(10)),
		rule.Field(&query.LastVisitFrom, rule.Max(10)),
		rule.Field(&query.LastVisitTo, rule.Max(10)),
	)
}

type directoryRow struct {
	Patient
	ActiveVisitID *uuid.UUID `json:"activeVisitId" db:"active_visit_id"`
	LastVisit     *string    `json:"lastVisit" db:"last_visit"`
}

type directoryPage struct {
	Rows     []directoryRow `json:"rows"`
	RowCount int            `json:"rowCount"`
}

type directorySummary struct {
	Total     int `json:"total"`
	CheckedIn int `json:"checkedIn" db:"checked_in"`
	New       int `json:"new"`
}

func queryDirectory(request *web.Request) *web.Response {
	query, err := request.Validate[directoryQuery]()
	if err != nil {
		return web.Fail(err)
	}
	if query.Number != nil {
		number, err := strconv.ParseInt(*query.Number, 10, 64)
		if err != nil || number < 1 {
			return web.Invalid("number", "Enter a positive patient number.")
		}
	}
	for _, field := range []struct {
		name  string
		value *string
	}{
		{"birthDate", query.BirthDate}, {"lastVisitFrom", query.LastVisitFrom}, {"lastVisitTo", query.LastVisitTo},
	} {
		if field.value != nil {
			date, err := time.Parse(time.DateOnly, *field.value)
			if err != nil || date.Year() < 1 {
				return web.Invalid(field.name, "Enter a valid date.")
			}
		}
	}
	if query.LastVisitFrom != nil && query.LastVisitTo != nil && *query.LastVisitFrom > *query.LastVisitTo {
		return web.Invalid("lastVisitTo", "The end date must be on or after the start date.")
	}
	page, err := listPatients(request, query)
	if err != nil {
		return web.Fail(err)
	}
	return web.JSON(page)
}

func directory() *db.Query {
	visits := db.Table("visits").Select("patient_id").
		SelectRaw("MAX(CASE WHEN stage = ? THEN id END) AS active_visit_id", "consulting").
		SelectRaw("strftime('%Y-%m-%d', MAX(checked_in_at)) AS last_visit").
		WhereNotNull("patient_id").GroupBy("patient_id")
	return db.Table("patients").LeftJoinSub(visits, "activity", "activity.patient_id", "=", "patients.id")
}

func summarizeDirectory(ctx context.Context) (directorySummary, error) {
	return directory().WhereNull("patients.archived_at").SelectRaw("COUNT(*) AS total, COUNT(activity.active_visit_id) AS checked_in, COUNT(*) - COUNT(activity.patient_id) AS new").
		First[directorySummary](ctx)
}

func listPatients(ctx context.Context, filters directoryQuery) (directoryPage, error) {
	query := directory()
	if filters.Status == "archived" {
		query = query.WhereNotNull("patients.archived_at")
	} else {
		query = query.WhereNull("patients.archived_at")
	}
	switch filters.Status {
	case "new":
		query = query.WhereNull("activity.patient_id")
	case "checked_in":
		query = query.WhereNotNull("activity.active_visit_id")
	case "seen":
		query = query.WhereNotNull("activity.patient_id").WhereNull("activity.active_visit_id")
	}
	if filters.Search != nil {
		term := strings.Join(strings.Fields(*filters.Search), " ")
		if term != "" {
			if number, err := strconv.ParseInt(strings.TrimPrefix(term, "#"), 10, 64); err == nil {
				query = query.WhereEq("patients.number", number)
			} else {
				for _, word := range strings.Fields(term) {
					query = query.WhereRaw("instr(lower(patients.first_name || ' ' || patients.last_name), lower(?)) > 0", word)
				}
			}
		}
	}
	if filters.Number != nil {
		query = query.WhereEq("patients.number", *filters.Number)
	}
	if filters.BirthDate != nil {
		query = query.WhereEq("patients.birth_date", *filters.BirthDate)
	}
	if filters.LastVisitFrom != nil {
		query = query.Where("activity.last_visit", ">=", *filters.LastVisitFrom)
	}
	if filters.LastVisitTo != nil {
		query = query.Where("activity.last_visit", "<=", *filters.LastVisitTo)
	}
	count, err := query.Count(ctx)
	if err != nil {
		return directoryPage{}, err
	}
	query = query.Select("patients.id", "patients.number", "patients.first_name", "patients.last_name", "patients.birth_date", "patients.archived_at", "patients.merged_into_id",
		"activity.active_visit_id", "activity.last_visit")
	order := " ASC"
	if filters.Desc {
		order = " DESC"
	}
	switch filters.Sort {
	case "name":
		query = query.OrderByRaw("patients.last_name COLLATE NOCASE" + order).
			OrderByRaw("patients.first_name COLLATE NOCASE" + order)
	case "birthDate":
		query = query.OrderByRaw("patients.birth_date" + order)
	case "lastVisit":
		query = query.OrderByRaw("activity.last_visit" + order + " NULLS LAST")
	}
	rows, err := query.OrderByRaw("patients.number"+order).ForPage(filters.Page, filters.Size).Get[directoryRow](ctx)
	if rows == nil {
		rows = []directoryRow{}
	}
	return directoryPage{Rows: rows, RowCount: count}, err
}
