package migrations

import (
	"slices"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/db/sqlite"
)

func TestVisitReplacementUpgradeRetiresDraftUnderPreviouslyVoidedInvoice(t *testing.T) {
	connection, err := db.Open(db.Config{URL: "sqlite::memory:"}, sqlite.Driver)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = connection.Close() })
	ctx := connection.Context(t.Context())
	replacement := slices.IndexFunc(All, func(migration db.Migration) bool {
		return migration.Name == "2026_12_21_000019_allow_visit_replacements"
	})
	if replacement < 0 {
		t.Fatal("replacement migration is not registered")
	}
	previous := All[:replacement]
	if _, err := (db.Migrator{DB: connection, Migrations: previous}).Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	for _, statement := range []string{
		`INSERT INTO users (id, name, email, password) VALUES (1, 'Staff', 'staff@example.test', 'unused')`,
		`INSERT INTO patients (id, first_name, last_name, birth_date) VALUES (1, 'Synthetic', 'History', '1980-01-01')`,
		`INSERT INTO visits (id, patient_id, stage) VALUES (1, 1, 'consultation_completed')`,
		`INSERT INTO optometry_exams (id, visit_id) VALUES (1, 1)`,
		`INSERT INTO prescriptions (id, exam_id, recorded_by) VALUES (1, 1, 1)`,
		`INSERT INTO dispensing_frames (id, code, name, currency, price_minor, on_hand) VALUES (1, 'FRAME', 'Frame', 'EUR', 100, 1)`,
		`INSERT INTO dispensing_lens_packages (id, code, name, currency, price_minor) VALUES (1, 'LENS', 'Lens', 'EUR', 100)`,
		`INSERT INTO visit_invoices (id, visit_id, currency, total_minor, created_by, created_at, voided_at) VALUES (1, 1, 'EUR', 8000, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
		`INSERT INTO dispensing_orders (id, visit_id, prescription_id, invoice_id, frame_id, lens_id, currency, frame_label, lens_label, frame_minor, lens_minor, recorded_by) VALUES (1, 1, 1, 1, 1, 1, 'EUR', 'Frame', 'Lens', 100, 100, 1)`,
		`INSERT INTO visit_invoice_lines (invoice_id, kind, description, amount_minor) VALUES (1, 'consultation', 'Consultation fee', 8000)`,
	} {
		if _, err := db.Exec(ctx, statement); err != nil {
			t.Fatal(err)
		}
	}
	if count, err := (db.Migrator{DB: connection, Migrations: All[:replacement+1]}).Migrate(ctx); err != nil || count != 1 {
		t.Fatalf("upgrade applied %d migrations: %v", count, err)
	}
	retired, err := db.Table("dispensing_orders").WhereEq("id", 1).WhereEq("version", 2).WhereNotNull("cancelled_at").Exists(ctx)
	if err != nil || !retired {
		t.Fatalf("old draft retired = %v: %v", retired, err)
	}
	ledger, err := db.Table("visit_invoice_lines").WhereEq("invoice_id", 1).Value[int64](ctx, "amount_minor")
	if err != nil || ledger != 8000 {
		t.Fatalf("original ledger amount = %d: %v", ledger, err)
	}
	if _, err := db.Exec(ctx, `INSERT INTO visit_invoices (id, visit_id, currency, total_minor, created_by, created_at, replaces_id) VALUES (2, 1, 'EUR', 9000, 1, CURRENT_TIMESTAMP, 1)`); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(ctx, `INSERT INTO visit_invoices (visit_id, currency, total_minor, created_by, created_at) VALUES (1, 'EUR', 9000, 1, CURRENT_TIMESTAMP)`); err == nil {
		t.Fatal("second active invoice was accepted")
	}
}
