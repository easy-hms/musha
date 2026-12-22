package dashboard

import (
	"context"
	"strconv"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/features/inventory"
	"app/features/patients"
	"app/features/users"
	"app/features/visits"
)

func Register(router *routing.Router) {
	users.StaffRoutes(router).Get("/dashboard", index).Name("clinic.overview")
}

type invoiceDue struct {
	ID       int64  `json:"id"`
	VisitID  int64  `json:"visitId"`
	Currency string `json:"currency"`
	Balance  int64  `json:"balanceMinor"`
}

type labException struct {
	VisitID int64  `json:"visitId"`
	Status  string `json:"status"`
}

func index(request *web.Request) *web.Response {
	admin, err := auth.Can(request, users.AdminAccess)
	if err != nil {
		return web.Fail(err)
	}
	now := patients.ClinicNow(request)
	day := now.Format(time.DateOnly)
	props := inertia.Props{"day": day, "displayDay": now.Format("Monday, 2 January 2006"), "lowStock": nil}
	invoicePage, _ := strconv.Atoi(request.URL.Query().Get("invoicePage"))
	err = db.Transaction(request, func(ctx context.Context) error {
		appointments, err := db.Table("patient_appointments").Where("starts_at", ">=", day+"T00:00").
			Where("starts_at", "<=", day+"T23:59").WhereIn("status", []string{"scheduled", "checked_in"}).Count(ctx)
		if err != nil {
			return err
		}
		actionable, err := visits.AwaitingStaff(ctx)
		if err != nil {
			return err
		}
		invoices := db.Table("visit_invoices").WhereNull("voided_at").WhereRaw("total_minor > paid_minor")
		unpaid, err := invoices.Count(ctx)
		if err != nil {
			return err
		}
		pages := max(1, (unpaid+4)/5)
		invoicePage = min(max(invoicePage, 1), pages)
		invoiceRows, err := invoices.Select("id", "visit_id", "currency").SelectRaw("total_minor - paid_minor AS balance").
			OrderBy("id").ForPage(invoicePage, 5).Get[invoiceDue](ctx)
		if err != nil {
			return err
		}
		exceptions := db.Table("lab_orders").Join("dispensing_orders", "dispensing_orders.id", "=", "lab_orders.dispensing_order_id").
			WhereNull("dispensing_orders.cancelled_at").WhereNull("lab_orders.handed_over_at").
			WhereIn("lab_orders.fulfillment_status", []string{"remake", "cancelled"}).
			WhereRaw(`NOT EXISTS (SELECT 1 FROM lab_orders AS replacement WHERE replacement.dispensing_order_id = dispensing_orders.id AND replacement.id > lab_orders.id)`)
		labCount, err := exceptions.Count(ctx)
		if err != nil {
			return err
		}
		labRows, err := exceptions.Select("dispensing_orders.visit_id").SelectRaw("lab_orders.fulfillment_status AS status").
			OrderBy("lab_orders.id").Limit(5).Get[labException](ctx)
		if err != nil {
			return err
		}
		props["appointments"], props["actionable"] = appointments, actionable
		props["unpaid"], props["invoiceRows"], props["invoicePage"], props["invoicePages"] = unpaid, invoiceRows, invoicePage, pages
		props["labCount"], props["labRows"] = labCount, labRows
		if admin {
			low, err := db.Table("dispensing_frames").WhereRaw(inventory.LowStock).Count(ctx)
			if err != nil {
				return err
			}
			props["lowStock"] = low
		}
		return nil
	})
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/dashboard/page", props)
}
