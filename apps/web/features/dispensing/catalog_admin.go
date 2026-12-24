package dispensing

import (
	"context"
	"errors"
	"strings"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/billing"
	"app/features/inventory"
	"app/features/users"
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
	ID        uuid.UUID `json:"id"`
	Code      string    `json:"code"`
	Name      string    `json:"name"`
	Currency  string    `json:"currency"`
	Price     int64     `json:"priceMinor" db:"price_minor"`
	OnHand    *int64    `json:"onHand"`
	Reserved  *int64    `json:"reserved"`
	Threshold *int64    `json:"threshold" db:"low_stock_threshold"`
	Banded    bool      `json:"banded"`
}

func indexCatalog(request *web.Request) *web.Response {
	frames, err := db.Table("dispensing_frames").Select("id", "code", "name", "currency", "price_minor", "on_hand", "reserved", "low_stock_threshold").
		OrderBy("name").Get[catalogListing](request)
	if err != nil {
		return web.Fail(err)
	}
	lenses, err := db.Table("dispensing_lens_packages").Select("id", "code", "name", "currency", "price_minor").
		SelectRaw("EXISTS (SELECT 1 FROM lens_price_bands WHERE lens_id = dispensing_lens_packages.id) AS banded").
		OrderBy("name").Get[catalogListing](request)
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/dispensing/catalog/page", inertia.Props{"frames": frames, "lenses": lenses, "lowStockOnly": request.URL.Query().Get("stock") == "low"})
}

var errDuplicateCatalog = errors.New("An item of this type already uses that code.")

func insertCatalog(ctx context.Context, table string, values db.Values, stock int64, actor *uuid.UUID) error {
	values["id"] = uuid.NewV7()
	return db.Transaction(ctx, func(ctx context.Context) error {
		count, err := db.Table(table).InsertOrIgnore(ctx, values)
		if err != nil {
			return err
		}
		if count != 1 {
			return errDuplicateCatalog
		}
		if table != "dispensing_frames" {
			return nil
		}
		frame, err := db.Table(table).WhereEq("code", values["code"]).First[catalogItem](ctx)
		if err != nil {
			return err
		}
		return inventory.RecordOpening(ctx, frame.ID, stock, actor)
	})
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
	var stock int64
	values := db.Values{"code": input.Code, "name": input.Name, "currency": input.Currency, "price_minor": input.Price}
	if input.Kind == "frame" {
		if input.Stock == nil {
			return web.Invalid("onHand", "Enter the units on hand, including zero if none.")
		}
		table = "dispensing_frames"
		stock = *input.Stock
		values["on_hand"] = stock
	}
	actor := users.CurrentUser(request).ID
	err = insertCatalog(request, table, values, stock, &actor)
	if errors.Is(err, errDuplicateCatalog) {
		return web.Invalid("code", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", "Catalog item added.")
	return web.RedirectRoute("administration.catalog.index")
}
