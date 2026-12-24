package dispensing_test

import (
	"fmt"
	"testing"

	"go.laravel.com/db"

	"app/features/users"
	"app/tests"
)

func TestCatalogAndPricingAdministrationRejectNonAdmins(t *testing.T) {
	client := tests.New(t)
	const catalog = "/administration/catalog"
	const pricing = catalog + "/lenses/1/pricing"
	for _, role := range []string{users.Staff, users.Clinician} {
		t.Run(role, func(t *testing.T) {
			account := client.Create(users.Factory, func(user *users.User) { user.Role = role })
			operator := client.ActingAs(&account)
			operator.Get(catalog).AssertForbidden()
			operator.PostJSON(catalog, map[string]any{"kind": "lens", "code": "LENS", "name": "Demo lens", "currency": "EUR", "priceMinor": 4000}).AssertForbidden()
			operator.Get(pricing).AssertForbidden()
			operator.PostJSON(pricing+"/bands", map[string]string{"sphere": "2", "cylinder": "1", "price": "60"}).AssertForbidden()
			operator.DeleteJSON(pricing + "/bands/1").AssertForbidden()
			operator.PostJSON(pricing+"/tint", map[string]string{"tintPrice": "12.50"}).AssertForbidden()
		})
	}
}

func TestAdminsSaveAndReplaceLensPriceBands(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	manager := client.Create(users.Factory, func(user *users.User) { user.Role = users.Admin })
	admin := client.ActingAs(&manager)
	lens := tests.Insert(t, ctx, "dispensing_lens_packages", db.Values{"code": "BAND", "name": "Banded lens", "currency": "EUR", "price_minor": 4000})
	pricing := fmt.Sprintf("/administration/catalog/lenses/%s/pricing", lens)
	band := map[string]string{"sphere": "2", "cylinder": "1", "price": "60"}
	admin.PostJSON(pricing+"/bands", band).AssertRedirect(pricing)
	band["price"] = "65"
	admin.PostJSON(pricing+"/bands", band).AssertRedirect(pricing)
	client.AssertDatabaseCount("lens_price_bands", 1)
	client.AssertDatabaseHas("lens_price_bands", db.Values{"lens_id": lens, "max_sphere": 200, "max_cylinder": 100, "price_minor": 6500})
}
