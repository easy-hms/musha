package inventory_test

import (
	"fmt"
	"testing"

	"go.laravel.com/db"

	"app/features/users"
	"app/tests"
)

func TestStockCountsRequireCurrentBalanceAndKeepReservationsCovered(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	adminUser := client.Create(users.Factory, func(user *users.User) { user.Role = users.Admin })
	admin := client.ActingAs(&adminUser)
	identifier, err := db.Table("dispensing_frames").InsertGetID(ctx, db.Values{
		"code": "COUNT", "name": "Demo Frame", "currency": "EUR", "price_minor": 1000, "on_hand": 5, "reserved": 2,
	})
	if err != nil {
		t.Fatal(err)
	}
	base := fmt.Sprintf("/administration/catalog/frames/%d", identifier)
	path := base + "/stock"
	admin.Get("/administration/catalog").AssertOK().AssertProp("frames.0.banded", false)
	for _, role := range []string{users.Staff, users.Clinician} {
		t.Run(role, func(t *testing.T) {
			account := client.Create(users.Factory, func(user *users.User) { user.Role = role })
			operator := client.ActingAs(&account)
			operator.Get(path).AssertForbidden()
			operator.PostJSON(path, map[string]any{"version": 1, "kind": "count", "units": 4, "reason": "Weekly count"}).AssertForbidden()
			operator.PostJSON(base+"/threshold", map[string]int{"threshold": 3}).AssertForbidden()
		})
	}
	admin.Get(path).AssertOK().AssertProp("frame.version", 1).AssertProp("frame.onHand", 5)
	count := map[string]any{"version": 1, "kind": "count", "units": 1, "reason": "Weekly count"}
	admin.PostJSON(path, count).AssertUnprocessable().AssertInvalid("units")
	count["units"] = 4
	admin.PostJSON(path, count).AssertRedirect(path)
	count["units"] = 3
	admin.PostJSON(path, count).AssertUnprocessable().AssertInvalid("units")
	admin.Get(path).AssertOK().AssertProp("frame.version", 2).AssertProp("frame.onHand", 4).
		AssertProp("rows.0.actor", adminUser.Name).AssertProp("rows.0.onHandDelta", -1).AssertPropCount("rows", 1)
	if _, err := db.Exec(ctx, `CREATE TRIGGER reject_movement BEFORE INSERT ON frame_stock_movements BEGIN SELECT RAISE(ABORT, 'ledger unavailable'); END`); err != nil {
		t.Fatal(err)
	}
	count["version"] = 2
	admin.PostJSON(path, count).AssertStatus(500)
	client.AssertDatabaseHas("dispensing_frames", db.Values{"id": identifier, "on_hand": 4, "reserved": 2, "stock_version": 2})
}
