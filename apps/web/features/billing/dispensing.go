package billing

import (
	"context"
	"errors"
	"slices"
	"time"
	"uuid"

	"go.laravel.com/db"
)

type VisitAccount struct {
	ID         uuid.UUID  `json:"id"`
	Currency   string     `json:"currency"`
	Total      int64      `json:"totalMinor" db:"total_minor"`
	Paid       int64      `json:"paidMinor" db:"paid_minor"`
	VoidedAt   *time.Time `json:"voidedAt" db:"voided_at"`
	ReplacesID *uuid.UUID `json:"-"`
}

func AccountForVisit(ctx context.Context, visitID uuid.UUID) (VisitAccount, error) {
	return invoicesForVisit(visitID).First[VisitAccount](ctx)
}

func SupportsCurrency(code string) bool {
	return slices.Contains(currencies, code)
}

func AddDispensingCharge(ctx context.Context, invoiceID, orderID uuid.UUID, amount int64, currency string) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		count, err := db.Table("visit_invoices").WhereEq("id", invoiceID).WhereEq("currency", currency).WhereNull("voided_at").
			Update(ctx, db.Values{"total_minor": db.Raw("total_minor + ?", amount)})
		if err != nil {
			return err
		}
		if count != 1 {
			return errors.New("dispensing invoice not found in the order currency")
		}
		return db.Table("visit_invoice_lines").Insert(ctx, db.Values{
			"id": uuid.NewV7(), "invoice_id": invoiceID, "dispensing_order_id": orderID, "kind": "dispensing",
			"description": "Optical dispensing", "amount_minor": amount,
		})
	})
}
