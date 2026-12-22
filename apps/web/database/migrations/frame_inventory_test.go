package migrations

import (
	"slices"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/db/sqlite"
)

func TestInventoryUpgradeOpensFromExistingBalance(t *testing.T) {
	connection, err := db.Open(db.Config{URL: "sqlite::memory:"}, sqlite.Driver)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = connection.Close() })
	ctx := connection.Context(t.Context())
	inventory := slices.IndexFunc(All, func(migration db.Migration) bool {
		return migration.Name == "2026_12_22_000023_add_frame_inventory"
	})
	if inventory < 0 {
		t.Fatal("inventory migration is not registered")
	}
	if _, err := (db.Migrator{DB: connection, Migrations: All[:inventory]}).Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(ctx, `INSERT INTO dispensing_frames (id, code, name, currency, price_minor, on_hand, reserved) VALUES (1, 'FRAME', 'Frame', 'EUR', 100, 3, 2)`); err != nil {
		t.Fatal(err)
	}
	if _, err := (db.Migrator{DB: connection, Migrations: All}).Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	opening, err := db.Table("frame_stock_movements").WhereEq("frame_id", 1).WhereEq("kind", "opening").
		WhereEq("on_hand_after", 3).WhereEq("reserved_after", 2).WhereNull("actor_id").Exists(ctx)
	if err != nil || !opening {
		t.Fatalf("existing balance captured = %v: %v", opening, err)
	}
}
