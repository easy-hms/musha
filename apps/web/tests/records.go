package tests

import (
	"context"
	"slices"
	"testing"
	"uuid"

	"go.laravel.com/db"

	"app/features/clinic"
)

var numberedTables = []string{"patients", "visits", "visit_invoices", "prescriptions", "outgoing_referrals", "dispensing_orders", "lab_orders"}

// Insert adds a fixture row under a new key, numbering it when its table is numbered.
func Insert(t testing.TB, ctx context.Context, table string, values db.Values) uuid.UUID {
	t.Helper()
	id := uuid.NewV7()
	values["id"] = id
	if _, set := values["number"]; !set && slices.Contains(numberedTables, table) {
		values["number"] = clinic.NextNumber(table)
	}
	if err := db.Table(table).Insert(ctx, values); err != nil {
		t.Fatal(err)
	}
	return id
}

// Number returns the display number of a row in a numbered table.
func Number(t testing.TB, ctx context.Context, table string, id uuid.UUID) int64 {
	t.Helper()
	number, err := db.Table(table).WhereEq("id", id).Value[int64](ctx, "number")
	if err != nil {
		t.Fatal(err)
	}
	return number
}
