package lab

import (
	"context"
	"strconv"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/patients"
)

type paging struct {
	Page int `json:"page"`
	Size int `json:"size"`
}

func (input *paging) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Page, rule.Min(1)), rule.Field(&input.Size, rule.In(10, 25, 50)))
}

type queueEntry struct {
	ID                uuid.UUID  `json:"id"`
	Number            int64      `json:"number"`
	VisitID           uuid.UUID  `json:"visitId" db:"visit_id"`
	VisitNumber       int64      `json:"visitNumber" db:"visit_number"`
	Frame             string     `json:"frame" db:"frame_label"`
	Lens              string     `json:"lens" db:"lens_label"`
	SubmittedAt       time.Time  `json:"submittedAt" db:"submitted_at"`
	SubmittedLocal    string     `json:"submittedLocal" db:"-"`
	HandedOverAt      *time.Time `json:"handedOverAt" db:"handed_over_at"`
	FulfillmentStatus string     `json:"fulfillmentStatus"`
}

type queuePage struct {
	Rows     []queueEntry `json:"rows"`
	RowCount int          `json:"rowCount"`
}

type queueSummary struct {
	Total  int `json:"total"`
	Today  int `json:"today"`
	Recent int `json:"recent"`
}

type queueQuery struct {
	Page   int     `json:"page"`
	Size   int     `json:"size"`
	Sort   string  `json:"sort"`
	Desc   bool    `json:"desc"`
	Number *string `json:"number"`
	Visit  *string `json:"visitNumber"`
	Frame  *string `json:"frame"`
	Lens   *string `json:"lens"`
	From   *string `json:"from"`
	To     *string `json:"to"`
}

func (input *queueQuery) Rules() validation.Rules {
	return validation.For(input,
		rule.Field(&input.Page, rule.Required, rule.Min(1), rule.Max(100000)),
		rule.Field(&input.Size, rule.Required, rule.In(10, 25, 50)),
		rule.Field(&input.Sort, rule.Required, rule.In("number", "visitNumber", "submittedAt")),
		rule.Field(&input.Number, rule.Max(19)), rule.Field(&input.Visit, rule.Max(19)),
		rule.Field(&input.Frame, rule.Max(100)), rule.Field(&input.Lens, rule.Max(100)),
		rule.Field(&input.From, rule.Max(10)), rule.Field(&input.To, rule.Max(10)),
	)
}

func index(request *web.Request) *web.Response {
	initial := paging{Page: 1, Size: 10}
	if err := request.QueryInto(&initial); err != nil {
		return web.Fail(err)
	}
	page, actualPage, err := listQueue(request, queueQuery{Page: initial.Page, Size: initial.Size, Sort: "submittedAt", Desc: true})
	if err != nil {
		return web.Fail(err)
	}
	initial.Page = actualPage
	today := date.StartOfDay(patients.ClinicNow(request))
	tomorrow, weekAgo := today.AddDate(0, 0, 1).UTC(), today.AddDate(0, 0, -6).UTC()
	summary, err := db.Table("lab_orders").SelectRaw(`COUNT(*) AS total,
		COUNT(CASE WHEN submitted_at >= ? AND submitted_at < ? THEN 1 END) AS today,
		COUNT(CASE WHEN submitted_at >= ? AND submitted_at < ? THEN 1 END) AS recent`,
		today.UTC(), tomorrow, weekAgo, tomorrow).First[queueSummary](request)
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/lab/queue/page", inertia.Props{"rows": page.Rows, "rowCount": page.RowCount, "paging": initial, "summary": summary})
}

func queryQueue(request *web.Request) *web.Response {
	filters, err := request.Validate[queueQuery]()
	if err != nil {
		return web.Fail(err)
	}
	for _, field := range []struct {
		name  string
		value *string
	}{{"number", filters.Number}, {"visitNumber", filters.Visit}} {
		if field.value != nil {
			number, err := strconv.ParseInt(*field.value, 10, 64)
			if err != nil || number < 1 {
				return web.Invalid(field.name, "Enter a positive number.")
			}
		}
	}
	for _, field := range []struct {
		name  string
		value *string
	}{{"from", filters.From}, {"to", filters.To}} {
		if field.value != nil {
			date, err := time.Parse(time.DateOnly, *field.value)
			if err != nil || date.Year() < 1 {
				return web.Invalid(field.name, "Enter a valid submission date.")
			}
		}
	}
	if filters.From != nil && filters.To != nil && *filters.From > *filters.To {
		return web.Invalid("to", "The end date must be on or after the start date.")
	}
	page, _, err := listQueue(request, filters)
	if err != nil {
		return web.Fail(err)
	}
	return web.JSON(page)
}

func listQueue(ctx context.Context, filters queueQuery) (queuePage, int, error) {
	query := db.Table("lab_orders").Join("dispensing_orders", "dispensing_orders.id", "=", "lab_orders.dispensing_order_id").
		Join("visits", "visits.id", "=", "dispensing_orders.visit_id")
	if filters.Number != nil {
		query = query.WhereEq("lab_orders.number", *filters.Number)
	}
	if filters.Visit != nil {
		query = query.WhereEq("visits.number", *filters.Visit)
	}
	if filters.Frame != nil {
		query = query.WhereRaw("instr(lower(lab_orders.frame_label), lower(?)) > 0", strings.TrimSpace(*filters.Frame))
	}
	if filters.Lens != nil {
		query = query.WhereRaw("instr(lower(lab_orders.lens_label), lower(?)) > 0", strings.TrimSpace(*filters.Lens))
	}
	if filters.From != nil {
		start, _, err := clinic.DayRange(ctx, *filters.From)
		if err != nil {
			return queuePage{}, 0, err
		}
		query = query.WhereGe("lab_orders.submitted_at", start)
	}
	if filters.To != nil {
		_, end, err := clinic.DayRange(ctx, *filters.To)
		if err != nil {
			return queuePage{}, 0, err
		}
		query = query.WhereLt("lab_orders.submitted_at", end)
	}
	count, err := query.Count(ctx)
	if err != nil {
		return queuePage{}, 0, err
	}
	actualPage := min(filters.Page, max(1, (count+filters.Size-1)/filters.Size))
	column := "lab_orders.submitted_at"
	switch filters.Sort {
	case "number":
		column = "lab_orders.number"
	case "visitNumber":
		column = "visits.number"
	}
	if filters.Desc {
		query = query.OrderByDesc(column)
	} else {
		query = query.OrderBy(column)
	}
	if column != "lab_orders.number" {
		query = query.OrderByDesc("lab_orders.number")
	}
	rows, err := query.Select("lab_orders.id", "lab_orders.number", "dispensing_orders.visit_id").SelectRaw("visits.number AS visit_number").Select("lab_orders.frame_label", "lab_orders.lens_label", "lab_orders.submitted_at", "lab_orders.handed_over_at", "lab_orders.fulfillment_status").
		ForPage(actualPage, filters.Size).Get[queueEntry](ctx)
	for index := range rows {
		rows[index].SubmittedLocal = *clinic.Minute(ctx, &rows[index].SubmittedAt)
	}
	return queuePage{Rows: rows, RowCount: count}, actualPage, err
}
