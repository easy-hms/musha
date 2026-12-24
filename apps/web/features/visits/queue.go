package visits

import (
	"context"
	"strconv"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/users"
)

type queueEntry struct {
	Progress    string     `json:"progress"`
	ID          uuid.UUID  `json:"id"`
	Number      int64      `json:"number"`
	Stage       string     `json:"stage"`
	PatientID   *uuid.UUID `json:"patientId" db:"patient_id"`
	PatientNum  *int64     `json:"patientNumber" db:"patient_number"`
	FirstName   *string    `json:"firstName" db:"first_name"`
	LastName    *string    `json:"lastName" db:"last_name"`
	CheckedIn   *string    `json:"checkedIn" db:"-"`
	CheckedInAt *time.Time `json:"-" db:"checked_in_at"`
}

type queuePage struct {
	Rows     []queueEntry `json:"rows"`
	RowCount int          `json:"rowCount"`
}

type queueSummary struct {
	Total      int `json:"total"`
	Consulting int `json:"consulting"`
	Completed  int `json:"completed"`
}

type queueQuery struct {
	Page  int     `json:"page"`
	Size  int     `json:"size"`
	Sort  string  `json:"sort"`
	Desc  bool    `json:"desc"`
	Stage string  `json:"stage"`
	Name  *string `json:"patientName"`
	Visit *string `json:"visitNumber"`
	From  *string `json:"from"`
	To    *string `json:"to"`
}

func (filters *queueQuery) Rules() validation.Rules {
	return validation.For(filters,
		rule.Field(&filters.Page, rule.Required, rule.Min(1), rule.Max(100000)),
		rule.Field(&filters.Size, rule.Required, rule.In(10, 25, 50)),
		rule.Field(&filters.Sort, rule.Required, rule.In("number", "name", "stage", "checkedIn")),
		rule.Field(&filters.Stage, rule.Required, rule.In("all", Consulting, ConsultationCompleted,
			"consultation_done", "dispensing", "payment_due", "lab", "lab_fulfillment", "lab_recovery", "handover", "complete", "cancelled")),
		rule.Field(&filters.Name, rule.Max(100)), rule.Field(&filters.Visit, rule.Max(19)),
		rule.Field(&filters.From, rule.Max(10)), rule.Field(&filters.To, rule.Max(10)),
	)
}

func index(request *web.Request) *web.Response {
	page, err := listQueue(request, queueQuery{Page: 1, Size: 10, Sort: "checkedIn", Desc: true, Stage: "all"})
	if err != nil {
		return web.Fail(err)
	}
	summary, err := db.Table("visits").SelectRaw(
		"COUNT(*) AS total, COUNT(CASE WHEN stage = ? THEN 1 END) AS consulting, COUNT(CASE WHEN stage = ? THEN 1 END) AS completed",
		Consulting, ConsultationCompleted,
	).First[queueSummary](request)
	if err != nil {
		return web.Fail(err)
	}
	canConsult, err := auth.Can(request, users.ViewClinicalVisit)
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/visits/queue/page", inertia.Props{
		"queue": page, "summary": summary, "canConsult": canConsult,
	})
}

func queryQueue(request *web.Request) *web.Response {
	filters, err := request.Validate[queueQuery]()
	if err != nil {
		return web.Fail(err)
	}
	if filters.Visit != nil {
		number, err := strconv.ParseInt(*filters.Visit, 10, 64)
		if err != nil || number < 1 {
			return web.Invalid("visitNumber", "Enter a positive visit number.")
		}
	}
	for _, field := range []struct {
		name string
		date *string
	}{{"from", filters.From}, {"to", filters.To}} {
		if field.date != nil {
			date, err := time.Parse(time.DateOnly, *field.date)
			if err != nil || date.Year() < 1 {
				return web.Invalid(field.name, "Enter a valid check-in date.")
			}
		}
	}
	if filters.From != nil && filters.To != nil && *filters.From > *filters.To {
		return web.Invalid("to", "The end date must be on or after the start date.")
	}
	page, err := listQueue(request, filters)
	if err != nil {
		return web.Fail(err)
	}
	return web.JSON(page)
}

func listQueue(ctx context.Context, filters queueQuery) (queuePage, error) {
	query := db.Table("visits").LeftJoin("patients", "patients.id", "=", "visits.patient_id")
	switch filters.Stage {
	case "all":
	case Consulting, ConsultationCompleted:
		query = query.WhereEq("visits.stage", filters.Stage)
	default:
		query = query.WhereRaw("("+progressCase+") = ?", filters.Stage)
	}
	if filters.Visit != nil {
		query = query.WhereEq("visits.number", *filters.Visit)
	}
	if filters.Name != nil {
		for _, word := range strings.Fields(*filters.Name) {
			query = query.WhereRaw("instr(lower(patients.first_name || ' ' || patients.last_name), lower(?)) > 0", word)
		}
	}
	if filters.From != nil {
		start, _, err := clinic.DayRange(ctx, *filters.From)
		if err != nil {
			return queuePage{}, err
		}
		query = query.WhereGe("visits.checked_in_at", start)
	}
	if filters.To != nil {
		_, end, err := clinic.DayRange(ctx, *filters.To)
		if err != nil {
			return queuePage{}, err
		}
		query = query.WhereLt("visits.checked_in_at", end)
	}
	count, err := query.Count(ctx)
	if err != nil {
		return queuePage{}, err
	}
	order := " ASC"
	if filters.Desc {
		order = " DESC"
	}
	switch filters.Sort {
	case "name":
		query = query.OrderByRaw("patients.last_name COLLATE NOCASE" + order + " NULLS LAST").
			OrderByRaw("patients.first_name COLLATE NOCASE" + order + " NULLS LAST")
	case "stage":
		query = query.OrderByRaw("CASE WHEN visits.stage = ? THEN 0 ELSE 1 END"+order, Consulting)
	case "checkedIn":
		query = query.OrderByRaw("visits.checked_in_at" + order + " NULLS LAST")
	}
	rows, err := query.Select("visits.id", "visits.number", "visits.stage", "visits.patient_id").SelectRaw("patients.number AS patient_number").Select("patients.first_name", "patients.last_name", "visits.checked_in_at").
		SelectRaw(progressSQL).
		OrderByRaw("visits.number"+order).ForPage(filters.Page, filters.Size).Get[queueEntry](ctx)
	if rows == nil {
		rows = []queueEntry{}
	}
	for index := range rows {
		rows[index].CheckedIn = clinic.Minute(ctx, rows[index].CheckedInAt)
	}
	return queuePage{Rows: rows, RowCount: count}, err
}
