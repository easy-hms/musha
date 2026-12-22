package dispensing

import (
	"strings"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/billing"
)

type catalogInput struct {
	Kind     string `json:"kind"`
	Code     string `json:"code"`
	Name     string `json:"name"`
	Currency string `json:"currency"`
	Price    int64  `json:"priceMinor"`
	Stock    *int64 `json:"onHand"`
}

func (input *catalogInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Kind, rule.Required, rule.In("frame", "lens")),
		rule.Field(&input.Code, rule.Required, rule.Max(32)), rule.Field(&input.Name, rule.Required, rule.Max(120)),
		rule.Field(&input.Currency, rule.Required), rule.Field(&input.Price, rule.Required, rule.Min(1), rule.Max(999999999)),
		rule.Field(&input.Stock, rule.Min(0), rule.Max(1000000)))
}

type catalogListing struct {
	ID       int64  `json:"id"`
	Code     string `json:"code"`
	Name     string `json:"name"`
	Currency string `json:"currency"`
	Price    int64  `json:"priceMinor" db:"price_minor"`
	OnHand   *int64 `json:"onHand"`
	Reserved *int64 `json:"reserved"`
}

func indexCatalog(request *web.Request) *web.Response {
	frames, err := db.Table("dispensing_frames").OrderBy("name").Get[catalogListing](request)
	if err != nil {
		return web.Fail(err)
	}
	lenses, err := db.Table("dispensing_lens_packages").Select("id", "code", "name", "currency", "price_minor").OrderBy("name").Get[catalogListing](request)
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/dispensing/catalog/page", inertia.Props{"frames": frames, "lenses": lenses})
}

func storeCatalogItem(request *web.Request) *web.Response {
	input, err := request.Validate[catalogInput]()
	if err != nil {
		return web.Fail(err)
	}
	input.Code, input.Name = strings.TrimSpace(input.Code), strings.TrimSpace(input.Name)
	if input.Code == "" || input.Name == "" {
		return web.Invalid("code", "Enter a catalog code and display name.")
	}
	if !billing.SupportsCurrency(input.Currency) {
		return web.Invalid("currency", "Choose a supported currency.")
	}
	table := "dispensing_lens_packages"
	values := db.Values{"code": input.Code, "name": input.Name, "currency": input.Currency, "price_minor": input.Price}
	if input.Kind == "frame" {
		if input.Stock == nil {
			return web.Invalid("onHand", "Enter the units on hand, including zero if none.")
		}
		table = "dispensing_frames"
		values["on_hand"] = *input.Stock
	}
	count, err := db.Table(table).InsertOrIgnore(request, values)
	if err != nil {
		return web.Fail(err)
	}
	if count != 1 {
		return web.Invalid("code", "An item of this type already uses that code.")
	}
	inertia.Flash(request, "notice", "Catalog item added.")
	return web.RedirectRoute("administration.catalog.index")
}
