package migrations

import (
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/db/sqlite"
)

func TestAVisitHasOneActiveInvoiceAtATime(t *testing.T) {
	connection, err := db.Open(db.Config{URL: "sqlite::memory:"}, sqlite.Driver)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = connection.Close() })
	ctx := connection.Context(t.Context())
	if _, err := (db.Migrator{DB: connection, Migrations: All}).Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	const staff, patient, visit = "0190a000-0000-7000-8000-000000000001", "0190a000-0000-7000-8000-000000000002", "0190a000-0000-7000-8000-000000000003"
	const voided, replacement = "0190a000-0000-7000-8000-000000000004", "0190a000-0000-7000-8000-000000000005"
	for _, statement := range []string{
		`INSERT INTO users (id, name, email, password) VALUES ('` + staff + `', 'Staff', 'staff@example.test', 'unused')`,
		`INSERT INTO patients (id, number, first_name, last_name, birth_date) VALUES ('` + patient + `', 1, 'Synthetic', 'History', '1980-01-01')`,
		`INSERT INTO visits (id, number, patient_id, stage) VALUES ('` + visit + `', 1, '` + patient + `', 'consultation_completed')`,
		`INSERT INTO visit_invoices (id, number, visit_id, currency, total_minor, created_by, created_at, voided_at)
		 VALUES ('` + voided + `', 1, '` + visit + `', 'EUR', 8000, '` + staff + `', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
		`INSERT INTO visit_invoices (id, number, visit_id, currency, total_minor, created_by, created_at, replaces_id)
		 VALUES ('` + replacement + `', 2, '` + visit + `', 'EUR', 9000, '` + staff + `', CURRENT_TIMESTAMP, '` + voided + `')`,
	} {
		if _, err := db.Exec(ctx, statement); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := db.Exec(ctx, `INSERT INTO visit_invoices (id, number, visit_id, currency, total_minor, created_by, created_at)
		VALUES ('0190a000-0000-7000-8000-000000000006', 3, '`+visit+`', 'EUR', 9000, '`+staff+`', CURRENT_TIMESTAMP)`); err == nil {
		t.Fatal("second active invoice was accepted")
	}
}
