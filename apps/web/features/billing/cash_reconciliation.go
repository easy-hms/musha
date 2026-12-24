package billing

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/routing"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/patients"
	"app/features/users"
)

func registerCashReconciliation(admin *routing.Router) {
	admin.Get("/administration/cash-reconciliation", indexCash).Name("administration.cash.index")
	admin.Post("/administration/cash-reconciliation", storeCashCount).Name("administration.cash.store")
}

const cashPageSize = 15

type cashFilter struct {
	Day      string `json:"day"`
	Currency string `json:"currency"`
	Page     int    `json:"page"`
}

type cashTotals struct {
	Received int64 `json:"received"`
	Refunded int64 `json:"refunded"`
	Payments int   `json:"payments"`
	Refunds  int   `json:"refunds"`
}

func (totals cashTotals) snapshot() string {
	return fmt.Sprintf("%d/%d/%d/%d", totals.Received, totals.Refunded, totals.Payments, totals.Refunds)
}

type cashEntry struct {
	ID          uuid.UUID `json:"id"`
	InvoiceID   uuid.UUID `json:"invoiceId"`
	InvoiceNum  int64     `json:"invoiceNumber" db:"invoice_number"`
	VisitID     uuid.UUID `json:"visitId"`
	AmountMinor int64     `json:"amountMinor"`
	Kind        string    `json:"kind"`
	Actor       string    `json:"actor"`
	Voided      bool      `json:"voided"`
	CreatedAt   time.Time `json:"-"`
	LocalTime   string    `json:"localTime" db:"-"`
}

type cashCount struct {
	ID             uuid.UUID `json:"id"`
	OpeningMinor   int64     `json:"openingMinor"`
	ReceivedMinor  int64     `json:"receivedMinor"`
	RefundedMinor  int64     `json:"refundedMinor"`
	CountedMinor   int64     `json:"countedMinor"`
	Note           string    `json:"note"`
	Actor          string    `json:"actor"`
	LedgerSnapshot string    `json:"-"`
	CreatedAt      time.Time `json:"-"`
	LocalTime      string    `json:"localTime" db:"-"`
}

func cashDay(value string, now time.Time) (time.Time, bool) {
	day, err := time.ParseInLocation(time.DateOnly, value, now.Location())
	return day, err == nil && day.Year() > 0 && value == day.Format(time.DateOnly) && value <= now.Format(time.DateOnly)
}

func cashSources(day time.Time, currency string) (payments, refunds *db.Query) {
	start, end := day.UTC(), day.AddDate(0, 0, 1).UTC()
	base := func(table string) *db.Query {
		return db.Table(table+" as movement").Join("visit_invoices", "visit_invoices.id", "=", "movement.invoice_id").
			WhereEq("visit_invoices.currency", currency).Where("movement.created_at", ">=", start).Where("movement.created_at", "<", end)
	}
	return base("visit_payments"), base("visit_invoice_events").WhereEq("movement.kind", "refund")
}

func summarizeCash(ctx context.Context, payments, refunds *db.Query) (cashTotals, error) {
	type aggregate struct {
		Amount  int64
		Entries int
	}
	const totals = "COALESCE(SUM(movement.amount_minor), 0) AS amount, COUNT(*) AS entries"
	received, err := payments.SelectRaw(totals).First[aggregate](ctx)
	if err != nil {
		return cashTotals{}, err
	}
	returned, err := refunds.SelectRaw(totals).First[aggregate](ctx)
	return cashTotals{Received: received.Amount, Refunded: returned.Amount, Payments: received.Entries, Refunds: returned.Entries}, err
}

func cashEntries(query *db.Query, kind string) *db.Query {
	return query.Join("users", "users.id", "=", "movement.recorded_by").
		Select("movement.id", "movement.invoice_id", "visit_invoices.visit_id", "movement.amount_minor", "movement.created_at").
		SelectRaw("visit_invoices.number AS invoice_number").SelectRaw("? AS kind, users.name AS actor, visit_invoices.voided_at IS NOT NULL AS voided", kind)
}

func countsFor(day, currency string) *db.Query {
	return db.Table("cash_reconciliations").WhereEq("cash_reconciliations.day", day).WhereEq("cash_reconciliations.currency", currency)
}

func indexCash(request *web.Request) *web.Response {
	now := patients.ClinicNow(request)
	filter := cashFilter{Day: now.Format(time.DateOnly), Currency: "EUR", Page: 1}
	if err := request.QueryInto(&filter); err != nil {
		return web.Fail(err)
	}
	day, valid := cashDay(filter.Day, now)
	if !valid || !SupportsCurrency(filter.Currency) || filter.Page < 1 {
		return web.Abort(400)
	}
	payments, refunds := cashSources(day, filter.Currency)
	var totals cashTotals
	var entries []cashEntry
	var counts []cashCount
	var pageCount int
	err := db.Transaction(request, func(ctx context.Context) error {
		var err error
		totals, err = summarizeCash(ctx, payments, refunds)
		if err != nil {
			return err
		}
		pageCount = max(1, (totals.Payments+totals.Refunds+cashPageSize-1)/cashPageSize)
		filter.Page = min(filter.Page, pageCount)
		entries, err = cashEntries(payments, "payment").UnionAll(cashEntries(refunds, "refund")).
			OrderByDesc("created_at").OrderBy("kind").OrderByDesc("id").ForPage(filter.Page, cashPageSize).Get[cashEntry](ctx)
		if err != nil {
			return err
		}
		counts, err = countsFor(filter.Day, filter.Currency).Join("users", "users.id", "=", "cash_reconciliations.recorded_by").
			Select("cash_reconciliations.*").SelectRaw("users.name AS actor").
			OrderByDesc("cash_reconciliations.id").Limit(5).Get[cashCount](ctx)
		return err
	})
	if err != nil {
		return web.Fail(err)
	}
	for index := range entries {
		entries[index].LocalTime = entries[index].CreatedAt.In(now.Location()).Format("15:04")
	}
	for index := range counts {
		counts[index].LocalTime = counts[index].CreatedAt.In(now.Location()).Format("2006-01-02 15:04")
	}
	latestID, hasNewCash := uuid.Nil(), false
	if len(counts) != 0 {
		latestID, hasNewCash = counts[0].ID, counts[0].LedgerSnapshot != totals.snapshot()
	}
	return inertia.Render("features/billing/reconciliation/page", inertia.Props{
		"filter": filter, "today": now.Format(time.DateOnly), "timezone": now.Location().String(), "currencies": currencies,
		"totals": totals, "snapshot": countSnapshot(totals, latestID), "hasNewCash": hasNewCash,
		"entries": entries, "counts": counts, "pageCount": pageCount,
	})
}

func countSnapshot(totals cashTotals, latestID uuid.UUID) string {
	return fmt.Sprintf("%s/%s", totals.snapshot(), latestID)
}

type cashCountInput struct {
	Day      string `json:"day"`
	Currency string `json:"currency"`
	Snapshot string `json:"snapshot"`
	Opening  string `json:"opening"`
	Counted  string `json:"counted"`
	Note     string `json:"note"`
}

func (input *cashCountInput) Rules() validation.Rules {
	return validation.For(input,
		rule.Field(&input.Day, rule.Required), rule.Field(&input.Currency, rule.Required, rule.In(currencies...)),
		rule.Field(&input.Snapshot, rule.Required, rule.Max(128)),
		rule.Field(&input.Opening, rule.Required, moneyRule()), rule.Field(&input.Counted, rule.Required, moneyRule()),
		rule.Field(&input.Note, rule.Max(500)),
	)
}

var errStaleCash = errors.New("Cash activity or a count has changed. Review the latest figures before saving.")
var errCashCountNote = errors.New("Explain the difference between expected and counted cash.")

func storeCashCount(request *web.Request) *web.Response {
	input, err := request.Validate[cashCountInput]()
	if err != nil {
		return web.Fail(err)
	}
	now := patients.ClinicNow(request)
	day, valid := cashDay(input.Day, now)
	if !valid {
		return web.Invalid("day", "Select a clinic day no later than today.")
	}
	opening, counted := minorUnits(input.Opening), minorUnits(input.Counted)
	note := strings.TrimSpace(input.Note)
	actor := users.CurrentUser(request).ID
	payments, refunds := cashSources(day, input.Currency)
	err = db.TransactionWithAttempts(request, 3, func(ctx context.Context) error {
		totals, err := summarizeCash(ctx, payments, refunds)
		if err != nil {
			return err
		}
		latest, err := countsFor(input.Day, input.Currency).OrderByDesc("id").Value[uuid.UUID](ctx, "id")
		if errors.Is(err, sql.ErrNoRows) {
			latest, err = uuid.Nil(), nil
		}
		if err != nil {
			return err
		}
		if input.Snapshot != countSnapshot(totals, latest) {
			return errStaleCash
		}
		if counted != opening+totals.Received-totals.Refunded && note == "" {
			return errCashCountNote
		}
		return db.Table("cash_reconciliations").Insert(ctx, db.Values{
			"id": uuid.NewV7(), "day": input.Day, "currency": input.Currency, "ledger_snapshot": totals.snapshot(),
			"opening_minor": opening, "received_minor": totals.Received, "refunded_minor": totals.Refunded,
			"counted_minor": counted, "note": note, "recorded_by": actor, "created_at": now.UTC(),
		})
	})
	if errors.Is(err, errStaleCash) {
		return web.Invalid("snapshot", err.Error())
	}
	if errors.Is(err, errCashCountNote) {
		return web.Invalid("note", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", "Cash count recorded.")
	return web.RedirectRoute("administration.cash.index").WithQuery(url.Values{"day": {input.Day}, "currency": {input.Currency}})
}
