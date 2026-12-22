package dispensing_test

import (
	"testing"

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
