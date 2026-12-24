package billing

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/patients"
	"app/features/users"
)

type invoiceEvent struct {
	ID        uuid.UUID `json:"id"`
	Kind      string    `json:"kind"`
	Amount    int64     `json:"amountMinor" db:"amount_minor"`
	Reason    string    `json:"reason"`
	Actor     string    `json:"recordedBy" db:"actor"`
	CreatedAt time.Time `json:"createdAt" db:"created_at"`
}

type eventInput struct {
	Kind      string    `json:"kind"`
	Amount    string    `json:"amount"`
	Reason    string    `json:"reason"`
	Key       string    `json:"submissionKey"`
	InvoiceID uuid.UUID `json:"invoiceId"`
}

func (input *eventInput) Rules() validation.Rules {
	return validation.For(input,
		rule.Field(&input.Kind, rule.Required, rule.In("debit", "credit", "refund", "void")),
		rule.Field(&input.Amount, moneyRule()),
		rule.Field(&input.Reason, rule.Required, rule.Max(500)),
		rule.Field(&input.Key, rule.Required, rule.Regex(`^[A-Z2-7]{26}$`)))
}

var errEventUnavailable = errors.New("This change is unavailable. Check the invoice balance, cash held, and dispensing status before retrying.")

func storeInvoiceEvent(request *web.Request) *web.Response {
	visit, failure := billableVisit(request)
	if failure != nil {
		return failure
	}
	input, err := request.Validate[eventInput]()
	if err != nil {
		return web.Fail(err)
	}
	input.Reason = strings.TrimSpace(input.Reason)
	if input.Reason == "" {
		return web.Invalid("reason", "Enter the reason for this invoice change.")
	}
	var amount int64
	if input.Kind != "void" {
		amount = minorUnits(input.Amount)
		if amount == 0 {
			return web.Invalid("amount", "Enter an amount greater than zero.")
		}
	}
	actor := users.CurrentUser(request).ID
	err = db.TransactionWithAttempts(request, 3, func(ctx context.Context) error {
		return applyInvoiceEvent(ctx, visit.ID, actor, amount, input)
	})
	if errors.Is(err, sql.ErrNoRows) {
		return web.Abort(409)
	}
	if errors.Is(err, errEventUnavailable) || errors.Is(err, errReusedKey) || errors.Is(err, errInvoiceChanged) {
		return web.Invalid("invoiceEvent", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", "Invoice history updated.")
	return web.RedirectRoute("visits.invoice.show", visit.ID)
}

func applyInvoiceEvent(ctx context.Context, visitID, actor uuid.UUID, amount int64, input eventInput) error {
	identifier, err := invoiceForWrite(ctx, visitID, input.InvoiceID)
	if err != nil {
		return err
	}
	now := patients.ClinicNow(ctx).UTC()
	events := db.Table("visit_invoice_events")
	count, err := events.InsertOrIgnore(ctx, db.Values{
		"id": uuid.NewV7(), "invoice_id": identifier, "recorded_by": actor, "amount_minor": amount, "kind": input.Kind,
		"reason": input.Reason, "submission_key": input.Key, "created_at": now,
	})
	if err != nil {
		return err
	}
	if count == 0 {
		same, err := events.WhereEq("invoice_id", identifier).WhereEq("submission_key", input.Key).
			WhereEq("recorded_by", actor).WhereEq("amount_minor", amount).WhereEq("kind", input.Kind).WhereEq("reason", input.Reason).Exists(ctx)
		if err == nil && !same {
			return errReusedKey
		}
		return err
	}
	account := db.Table("visit_invoices").WhereEq("id", identifier).WhereNull("voided_at").WhereNotExists(invoiceLabOrders(identifier))
	var values db.Values
	switch input.Kind {
	case "debit":
		values = db.Values{"total_minor": db.Raw("total_minor + ?", amount)}
	case "credit":
		account = account.WhereRaw(`total_minor - paid_minor >= ? AND total_minor - ? > coalesce((
			SELECT sum(frame_minor + lens_minor) FROM dispensing_orders
			WHERE invoice_id = visit_invoices.id AND confirmed_at IS NOT NULL AND cancelled_at IS NULL
		), 0)`, amount, amount)
		values = db.Values{"total_minor": db.Raw("total_minor - ?", amount)}
	case "refund":
		account = account.Where("paid_minor", ">=", amount)
		values = db.Values{"paid_minor": db.Raw("paid_minor - ?", amount)}
	case "void":
		account = account.WhereEq("paid_minor", 0).WhereNotExists(activeConfirmedOrders(identifier))
		values = db.Values{"voided_at": now}
	}
	count, err = account.Update(ctx, values)
	if err != nil {
		return err
	}
	if count != 1 {
		return errEventUnavailable
	}
	if input.Kind == "void" {
		_, err = db.Table("dispensing_orders").WhereEq("invoice_id", identifier).WhereNull("confirmed_at").WhereNull("cancelled_at").
			Update(ctx, db.Values{"cancelled_at": now, "version": db.Raw("version + 1")})
	}
	return err
}

func invoiceLabOrders(invoiceID uuid.UUID) *db.Query {
	return db.Table("lab_orders").Join("dispensing_orders", "dispensing_orders.id", "=", "lab_orders.dispensing_order_id").
		WhereEq("dispensing_orders.invoice_id", invoiceID).Where("lab_orders.fulfillment_status", "<>", "cancelled")
}

func activeConfirmedOrders(invoiceID uuid.UUID) *db.Query {
	return db.Table("dispensing_orders").WhereEq("invoice_id", invoiceID).WhereNotNull("confirmed_at").WhereNull("cancelled_at")
}

var ErrDispensingCredit = errors.New("The invoice cannot absorb the dispensing credit. Refund enough cash or reverse prior credits before cancelling.")

func ReverseDispensingCharge(ctx context.Context, invoiceID, orderID, actor uuid.UUID, reason string) error {
	amount, err := db.Table("visit_invoice_lines").WhereEq("invoice_id", invoiceID).WhereEq("dispensing_order_id", orderID).
		WhereEq("kind", "dispensing").Value[int64](ctx, "amount_minor")
	if err != nil {
		return err
	}
	count, err := db.Table("visit_invoices").WhereEq("id", invoiceID).WhereNull("voided_at").
		WhereRaw("total_minor - paid_minor >= ? AND total_minor > ?", amount, amount).
		Update(ctx, db.Values{"total_minor": db.Raw("total_minor - ?", amount)})
	if err != nil {
		return err
	}
	if count != 1 {
		return ErrDispensingCredit
	}
	return db.Table("visit_invoice_events").Insert(ctx, db.Values{
		"id": uuid.NewV7(), "invoice_id": invoiceID, "dispensing_order_id": orderID, "kind": "dispensing_credit", "amount_minor": amount,
		"recorded_by": actor, "reason": reason, "created_at": time.Now().UTC(),
	})
}
