package patients

import (
	"context"
	"time"
	"uuid"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/users"
)

type activityEntry struct {
	ID          uuid.UUID  `json:"id"`
	Number      *int64     `json:"number,omitempty"`
	StartsAt    *string    `json:"startsAt" db:"starts_at"`
	CheckedInAt *time.Time `json:"-" db:"checked_in_at"`
	Status      string     `json:"status"`
	VisitID     *uuid.UUID `json:"visitId,omitempty" db:"visit_id"`
	VisitNumber *int64     `json:"visitNumber,omitempty" db:"visit_number"`
	Replaces    *uuid.UUID `json:"replacesId,omitempty" db:"replaces_id"`
}

type activitySummary struct {
	Upcoming []activityEntry `json:"upcoming"`
	Past     []activityEntry `json:"past"`
	Visits   []activityEntry `json:"visits"`
}

func summarizeActivity(ctx context.Context, patientID uuid.UUID) (activitySummary, error) {
	var summary activitySummary
	now := clinicMinute(ctx)
	upcoming, err := appointments(patientID).Where("starts_at", ">=", now).WhereEq("status", "scheduled").
		OrderBy("starts_at").OrderBy("id").Limit(3).Get[activityEntry](ctx)
	if err != nil {
		return summary, err
	}
	past, err := appointments(patientID).Where("starts_at", "<", now).
		OrderByDesc("starts_at").OrderByDesc("id").Limit(3).Get[activityEntry](ctx)
	if err != nil {
		return summary, err
	}
	recentVisits, err := visitActivity(patientID).OrderByDesc("checked_in_at").OrderByDesc("id").Limit(3).Get[activityEntry](ctx)
	return activitySummary{Upcoming: upcoming, Past: past, Visits: recentVisits}, err
}

type activityFilters struct {
	Page   int    `json:"page"`
	Size   int    `json:"size"`
	Period string `json:"period"`
	Status string `json:"status"`
	From   string `json:"from"`
	To     string `json:"to"`
}

func (filters *activityFilters) Rules() validation.Rules {
	return validation.For(filters,
		rule.Field(&filters.Page, rule.Min(1)),
		rule.Field(&filters.Size, rule.In(10, 25, 50)),
		rule.Field(&filters.Period, rule.In("upcoming", "past")),
		rule.Field(&filters.Status, rule.In("scheduled", "cancelled", "checked_in", "no_show", "rescheduled", "consulting", "consultation_completed")),
		rule.Field(&filters.From, rule.Max(10)),
		rule.Field(&filters.To, rule.Max(10)),
	)
}

func appointmentsIndex(request *web.Request) *web.Response {
	return activityIndex(request, true)
}

func visitsIndex(request *web.Request) *web.Response {
	return activityIndex(request, false)
}

func activityIndex(request *web.Request, isAppointments bool) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	filters := activityFilters{Page: 1, Size: 10}
	if err := request.QueryInto(&filters); err != nil {
		return web.Fail(err)
	}
	if !validDate(filters.From) {
		filters.From = ""
	}
	if !validDate(filters.To) {
		filters.To = ""
	}
	if filters.From != "" && filters.To != "" && filters.From > filters.To {
		return web.Abort(400)
	}
	now := clinicMinute(request)
	var query *db.Query
	if isAppointments {
		query = appointments(patient.ID)
		switch filters.Status {
		case "scheduled", "cancelled", "checked_in", "no_show", "rescheduled":
		default:
			filters.Status = ""
		}
		switch filters.Period {
		case "upcoming":
			query = query.Where("starts_at", ">=", now)
		case "past":
			query = query.Where("starts_at", "<", now)
		}
	} else {
		query = visitActivity(patient.ID)
		filters.Period = ""
		if filters.Status != "consulting" && filters.Status != "consultation_completed" {
			filters.Status = ""
		}
	}
	if filters.Status != "" {
		column := "stage"
		if isAppointments {
			column = "status"
		}
		query = query.WhereEq(column, filters.Status)
	}
	if filters.From != "" {
		if isAppointments {
			query = query.WhereRaw("substr(starts_at, 1, 10) >= ?", filters.From)
		} else if start, _, err := clinic.DayRange(request, filters.From); err == nil {
			query = query.WhereGe("checked_in_at", start)
		}
	}
	if filters.To != "" {
		if isAppointments {
			query = query.WhereRaw("substr(starts_at, 1, 10) <= ?", filters.To)
		} else if _, end, err := clinic.DayRange(request, filters.To); err == nil {
			query = query.WhereLt("checked_in_at", end)
		}
	}
	count, err := query.Count(request)
	if err != nil {
		return web.Fail(err)
	}
	filters.Page = min(filters.Page, max(1, (count+filters.Size-1)/filters.Size))
	switch {
	case !isAppointments:
		query = query.OrderByDesc("checked_in_at").OrderByDesc("id")
	case filters.Period == "upcoming":
		query = query.OrderBy("starts_at").OrderBy("id")
	default:
		query = query.OrderByDesc("starts_at").OrderByDesc("id")
	}
	rows, err := query.ForPage(filters.Page, filters.Size).Get[activityEntry](request)
	if err != nil {
		return web.Fail(err)
	}
	for index, row := range rows {
		if row.CheckedInAt != nil {
			rows[index].StartsAt = clinic.Minute(request, row.CheckedInAt)
		}
	}
	canViewVisit, err := auth.Can(request, users.ViewClinicalVisit)
	if err != nil {
		return web.Fail(err)
	}
	var recalls []recallBooking
	if isAppointments && patient.ArchivedAt == nil {
		recalls, err = unbookedRecalls(patient.ID).OrderBy("exam.recall_date").Get[recallBooking](request)
		if err != nil {
			return web.Fail(err)
		}
	}
	return inertia.Render("features/patients/profile/activity/page", inertia.Props{
		"patient": patient, "rows": rows, "rowCount": count, "filters": filters, "isAppointments": isAppointments,
		"clinicNow": now, "canViewVisit": canViewVisit, "recalls": recalls,
	})
}

func appointments(patientID uuid.UUID) *db.Query {
	return db.Table("patient_appointments").WhereEq("patient_id", patientID).Select("id", "starts_at", "status", "visit_id", "replaces_id").
		SelectRaw("(SELECT number FROM visits WHERE visits.id = patient_appointments.visit_id) AS visit_number")
}

func visitActivity(patientID uuid.UUID) *db.Query {
	return db.Table("visits").WhereEq("patient_id", patientID).Select("id", "number").
		SelectRaw("stage AS status, checked_in_at")
}

func validDate(value string) bool {
	date, err := time.Parse(time.DateOnly, value)
	return err == nil && date.Year() > 0
}
