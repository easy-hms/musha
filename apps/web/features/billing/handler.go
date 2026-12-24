package billing

import (
	"context"
	"crypto/rand"
	"database/sql"
	"errors"
	"strconv"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/routing"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/patients"
	"app/features/users"
	"app/features/visits"
)

func Register(router *routing.Router) {
	staff := users.StaffRoutes(router)
	registerCashReconciliation(staff.Middleware(users.Require(users.AdminAccess)))
	staff.Post("/visits/{visit}/invoice", store).Middleware(users.Require(createInvoice)).Name("visits.invoice.store")
	staff.Post("/visits/{visit}/invoice/payments", storePayment).Middleware(users.Require(recordPayment)).Name("visits.invoice.payments.store")
	staff.Post("/visits/{visit}/invoice/events", storeInvoiceEvent).Middleware(users.Require(users.AdminAccess)).Name("visits.invoice.events.store")
}

func createInvoice(ctx context.Context, user *users.User) error { return users.StaffAccess(ctx, user) }

func recordPayment(ctx context.Context, user *users.User) error { return users.StaffAccess(ctx, user) }

var currencies = []string{"BWP", "EUR", "GBP", "USD", "ZAR"}

type invoice struct {
	ID         uuid.UUID  `json:"id"`
	Number     int64      `json:"number"`
	Currency   string     `json:"currency"`
	Total      int64      `json:"totalMinor" db:"total_minor"`
	Paid       int64      `json:"paidMinor" db:"paid_minor"`
	VoidedAt   *time.Time `json:"voidedAt" db:"voided_at"`
	ReplacesID *uuid.UUID `json:"replacesId"`
	Replaces   *int64     `json:"replacesNumber" db:"replaces_number"`
}

type payment struct {
	ID        uuid.UUID `json:"id"`
	Amount    int64     `json:"amountMinor" db:"amount_minor"`
	Actor     string    `json:"recordedBy" db:"actor"`
	CreatedAt time.Time `json:"createdAt" db:"created_at"`
}

type invoiceLine struct {
	ID          uuid.UUID `json:"id"`
	Description string    `json:"description"`
	Amount      int64     `json:"amountMinor" db:"amount_minor"`
}

type invoiceInput struct {
	Currency   string    `json:"currency"`
	Amount     string    `json:"amount"`
	ReplacesID uuid.UUID `json:"replacesId"`
}

func (input *invoiceInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Currency, rule.Required, rule.In(currencies...)),
		rule.Field(&input.Amount, rule.Required, moneyRule()))
}

type paymentInput struct {
	Amount    string    `json:"amount"`
	Key       string    `json:"submissionKey"`
	InvoiceID uuid.UUID `json:"invoiceId"`
}

func (input *paymentInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Amount, rule.Required, moneyRule()),
		rule.Field(&input.Key, rule.Required, rule.Regex(`^[A-Z2-7]{26}$`)))
}

func moneyRule() rule.Check {
	return rule.Regex(`^[0-9]{1,7}(\.[0-9]{1,2})?$`)
}

func minorUnits(value string) int64 {
	whole, fraction, _ := strings.Cut(value, ".")
	units, _ := strconv.ParseInt(whole+fraction+strings.Repeat("0", 2-len(fraction)), 10, 64)
	return units
}

func invoicesForVisit(visitID uuid.UUID) *db.Query {
	return db.Table("visit_invoices").WhereEq("visit_id", visitID).OrderByDesc("id")
}

func invoiceRecords(visitID uuid.UUID) *db.Query {
	return invoicesForVisit(visitID).Select("visit_invoices.*").
		SelectRaw("(SELECT replaced.number FROM visit_invoices AS replaced WHERE replaced.id = visit_invoices.replaces_id) AS replaces_number")
}

func InvoiceProps(ctx context.Context, visitID, historyID uuid.UUID) (inertia.Props, error) {
	var record *invoice
	var payments []payment
	var lines []invoiceLine
	var events []invoiceEvent
	var labSubmitted bool
	var activeOrder bool
	var history []invoice
	var replacement *invoice
	err := db.Transaction(ctx, func(ctx context.Context) error {
		saved, err := invoiceRecords(visitID).First[invoice](ctx)
		if errors.Is(err, sql.ErrNoRows) {
			if historyID != uuid.Nil() {
				return err
			}
			return nil
		}
		if err != nil {
			return err
		}
		history, err = invoiceRecords(visitID).WhereNotNull("voided_at").Get[invoice](ctx)
		if err != nil {
			return err
		}
		if historyID != uuid.Nil() {
			saved, err = invoiceRecords(visitID).WhereEq("id", historyID).WhereNotNull("voided_at").First[invoice](ctx)
			if err != nil {
				return err
			}
		} else if saved.VoidedAt != nil {
			replacement = &saved
		}
		record = &saved
		events, err = db.Table("visit_invoice_events").Join("users", "users.id", "=", "visit_invoice_events.recorded_by").
			WhereEq("invoice_id", saved.ID).Select("visit_invoice_events.*").SelectRaw("users.name AS actor").
			OrderByDesc("visit_invoice_events.id").Get[invoiceEvent](ctx)
		if err != nil {
			return err
		}
		activeOrder, err = activeConfirmedOrders(saved.ID).Exists(ctx)
		if err != nil {
			return err
		}
		labSubmitted, err = invoiceLabOrders(saved.ID).Exists(ctx)
		if err != nil {
			return err
		}
		lines, err = db.Table("visit_invoice_lines").WhereEq("invoice_id", saved.ID).OrderBy("id").Get[invoiceLine](ctx)
		if err != nil {
			return err
		}
		payments, err = db.Table("visit_payments").Join("users", "users.id", "=", "visit_payments.recorded_by").
			WhereEq("invoice_id", saved.ID).Select("visit_payments.id", "amount_minor", "visit_payments.created_at").
			SelectRaw("users.name AS actor").OrderByDesc("visit_payments.id").Get[payment](ctx)
		return err
	})
	if err != nil {
		return nil, err
	}
	canCorrectInvoice, err := auth.Can(ctx, users.AdminAccess)
	if err != nil {
		return nil, err
	}
	return inertia.Props{
		"invoice": record, "payments": payments, "lines": lines,
		"currencies": currencies, "submissionKey": rand.Text(), "eventKey": rand.Text(),
		"events": events, "labSubmitted": labSubmitted, "activeOrder": activeOrder, "canCorrectInvoice": canCorrectInvoice,
		"invoiceHistory": history, "replacementInvoice": replacement, "viewingInvoiceHistory": historyID != uuid.Nil(),
	}, nil
}

func store(request *web.Request) *web.Response {
	visit, failure := billableVisit(request)
	if failure != nil {
		return failure
	}
	input, err := request.Validate[invoiceInput]()
	if err != nil {
		return web.Fail(err)
	}
	amount := minorUnits(input.Amount)
	if amount == 0 {
		return web.Invalid("amount", "Enter a consultation fee greater than zero.")
	}
	var created bool
	err = db.Transaction(request, func(ctx context.Context) error {
		table := db.Table("visit_invoices")
		latest, err := invoiceRecords(visit.ID).First[invoice](ctx)
		identifier := uuid.NewV7()
		values := db.Values{
			"id": identifier, "number": clinic.NextNumber("visit_invoices"), "visit_id": visit.ID, "currency": input.Currency, "total_minor": amount,
			"created_by": users.CurrentUser(request).ID, "created_at": time.Now().UTC(),
		}
		switch {
		case err == nil && latest.VoidedAt == nil:
			return nil
		case err == nil && latest.ID == input.ReplacesID:
			values["replaces_id"] = latest.ID
		case errors.Is(err, sql.ErrNoRows) && input.ReplacesID == uuid.Nil():
		case err != nil && !errors.Is(err, sql.ErrNoRows):
			return err
		default:
			return errInvoiceChanged
		}
		if err := table.Insert(ctx, values); err != nil {
			return err
		}
		created = true
		return db.Table("visit_invoice_lines").Insert(ctx, db.Values{
			"id": uuid.NewV7(), "invoice_id": identifier, "kind": "consultation", "description": "Consultation fee", "amount_minor": amount,
		})
	})
	if errors.Is(err, errInvoiceChanged) {
		return web.Invalid("amount", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	if !created {
		inertia.Flash(request, "notice", "An invoice already exists for this visit. No charge was changed.")
	} else {
		inertia.Flash(request, "notice", "Consultation invoice created.")
	}
	return web.RedirectRoute("visits.invoice.show", visit.ID)
}

var (
	errOverpayment    = errors.New("Payment exceeds this invoice’s outstanding balance.")
	errReusedKey      = errors.New("This submission was already recorded with different details. Reload the invoice before retrying.")
	errInvoiceChanged = errors.New("The invoice changed. Reload the workspace before retrying.")
)

func invoiceForWrite(ctx context.Context, visitID, expectedID uuid.UUID) (uuid.UUID, error) {
	latest, err := invoiceRecords(visitID).First[invoice](ctx)
	if err != nil {
		return uuid.UUID{}, err
	}
	if expectedID == latest.ID || (expectedID == uuid.Nil() && latest.ReplacesID == nil) {
		return latest.ID, nil
	}
	return uuid.UUID{}, errInvoiceChanged
}

func storePayment(request *web.Request) *web.Response {
	visit, failure := billableVisit(request)
	if failure != nil {
		return failure
	}
	input, err := request.Validate[paymentInput]()
	if err != nil {
		return web.Fail(err)
	}
	amount := minorUnits(input.Amount)
	if amount == 0 {
		return web.Invalid("amount", "Enter a cash payment greater than zero.")
	}
	actorID := users.CurrentUser(request).ID
	var replayed bool
	err = db.Transaction(request, func(ctx context.Context) error {
		identifier, err := invoiceForWrite(ctx, visit.ID, input.InvoiceID)
		if err != nil {
			return err
		}
		payments := db.Table("visit_payments")
		count, err := payments.InsertOrIgnore(ctx, db.Values{
			"id": uuid.NewV7(), "invoice_id": identifier, "submission_key": input.Key, "amount_minor": amount,
			"recorded_by": actorID, "created_at": patients.ClinicNow(ctx).UTC(),
		})
		if err != nil {
			return err
		}
		if count == 0 {
			replayed, err = payments.WhereEq("invoice_id", identifier).WhereEq("submission_key", input.Key).
				WhereEq("amount_minor", amount).WhereEq("recorded_by", actorID).Exists(ctx)
			if err == nil && !replayed {
				return errReusedKey
			}
			return err
		}
		updated, err := db.Table("visit_invoices").WhereEq("id", identifier).
			WhereNull("voided_at").
			WhereRaw("total_minor - paid_minor >= ?", amount).
			Update(ctx, db.Values{"paid_minor": db.Raw("paid_minor + ?", amount)})
		if err == nil && updated != 1 {
			return errOverpayment
		}
		return err
	})
	if errors.Is(err, sql.ErrNoRows) {
		return web.Abort(409)
	}
	if errors.Is(err, errOverpayment) || errors.Is(err, errReusedKey) || errors.Is(err, errInvoiceChanged) {
		return web.Invalid("amount", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	if replayed {
		inertia.Flash(request, "notice", "This cash payment was already recorded.")
	} else {
		inertia.Flash(request, "notice", "Cash payment recorded.")
	}
	return web.RedirectRoute("visits.invoice.show", visit.ID)
}

func billableVisit(request *web.Request) (visits.Visit, *web.Response) {
	visit, err := model.FromRoute[visits.Visit](request)
	if err != nil {
		return visit, web.Fail(err)
	}
	if visit.PatientID == nil || (visit.Stage != visits.Consulting && visit.Stage != visits.ConsultationCompleted) {
		return visit, web.Abort(409)
	}
	return visit, nil
}
