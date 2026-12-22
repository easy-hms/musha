package visits_test

import (
	"testing"
	"time"

	"go.laravel.com/db"

	"app/features/users"
	"app/features/visits"
	"app/tests"
)

func TestCashReconciliationSeparatesCurrenciesAndPreservesCounts(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	adminUser := client.Create(users.Factory, func(user *users.User) { user.Role = users.Admin })
	staffUser := client.Create(users.Factory)
	admin := client.ActingAs(&adminUser)
	staff := client.ActingAs(&staffUser)
	day := time.Date(2025, time.March, 30, 0, 0, 0, 0, time.Local)
	start, end := day.UTC(), day.AddDate(0, 0, 1).UTC()
	const endpoint = "/administration/cash-reconciliation"
	path := endpoint + "?currency=EUR&day=" + day.Format(time.DateOnly)

	addInvoice := func(currency string, voided *time.Time) int64 {
		visit := insertExamFixture(t, ctx, "visits", db.Values{"stage": visits.ConsultationCompleted})
		return insertExamFixture(t, ctx, "visit_invoices", db.Values{
			"visit_id": visit, "currency": currency, "total_minor": 8000, "created_by": adminUser.ID,
			"created_at": start.Add(-time.Hour), "voided_at": voided,
		})
	}
	eur, usd, active := addInvoice("EUR", &end), addInvoice("USD", nil), addInvoice("EUR", nil)
	addPayment := func(invoice, amount int64, at time.Time, key string) {
		insertExamFixture(t, ctx, "visit_payments", db.Values{
			"invoice_id": invoice, "amount_minor": amount, "recorded_by": staffUser.ID, "created_at": at, "submission_key": key,
		})
	}
	addPayment(eur, 900, start.Add(-time.Second), "before")
	addPayment(eur, 4000, start, "start")
	addPayment(eur, 2000, end, "tomorrow")
	addPayment(usd, 5000, start, "usd")
	for _, kind := range []string{"refund", "debit", "void"} {
		insertExamFixture(t, ctx, "visit_invoice_events", db.Values{
			"invoice_id": eur, "kind": kind, "amount_minor": 1000, "reason": "Synthetic", "recorded_by": adminUser.ID, "created_at": start.Add(time.Hour),
		})
	}
	staff.Get(path).AssertForbidden()
	staff.PostJSON(endpoint, nil).AssertForbidden()
	admin.Get(path).AssertOK().AssertInertia("features/billing/reconciliation/page").
		AssertProp("totals.received", 4000).AssertProp("totals.refunded", 1000).AssertPropCount("entries", 2).
		AssertProp("entries.0.kind", "refund").AssertProp("entries.0.voided", true).AssertProp("entries.1.localTime", "00:00").
		AssertProp("snapshot", "4000/1000/1/1/0")
	admin.Get(endpoint+"?day="+day.Format(time.DateOnly)+"&currency=USD").AssertOK().AssertProp("totals.received", 5000).AssertProp("totals.refunded", 0)
	input := map[string]string{"day": day.Format(time.DateOnly), "currency": "EUR", "opening": "20", "counted": "49", "snapshot": "4000/1000/1/1/0"}
	admin.PostJSON(endpoint, input).AssertUnprocessable().AssertInvalid("note")
	input["note"] = "One euro short"
	admin.PostJSON(endpoint, input).AssertRedirect(path)
	admin.Get(path).AssertOK().AssertProp("counts.0.countedMinor", 4900).AssertProp("hasNewCash", false)
	addPayment(active, 500, start.Add(2*time.Hour), "late")
	input["snapshot"] = "4000/1000/1/1/1"
	admin.PostJSON(endpoint, input).AssertUnprocessable().AssertInvalid("snapshot")
	admin.Get(path).AssertOK().AssertProp("hasNewCash", true).AssertProp("snapshot", "4500/1000/2/1/1")
	input["snapshot"], input["counted"], input["note"] = "4500/1000/2/1/1", "55", ""
	admin.PostJSON(endpoint, input).AssertRedirect(path)
	admin.Get(path).AssertOK().AssertPropCount("counts", 2).AssertProp("counts.1.note", "One euro short").AssertProp("hasNewCash", false)
}
