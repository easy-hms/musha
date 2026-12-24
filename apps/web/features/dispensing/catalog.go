package dispensing

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"uuid"

	"go.laravel.com/console"
	"go.laravel.com/db"

	"app/features/billing"
)

type catalogItem struct {
	ID    uuid.UUID `json:"id"`
	Code  string    `json:"code"`
	Name  string    `json:"name"`
	Price int64     `json:"priceMinor" db:"price_minor"`
}

func (item catalogItem) label() string { return item.Code + " · " + item.Name }

type frame struct {
	catalogItem
	Available int64 `json:"available"`
}

type AddCatalogItem struct{}

func (*AddCatalogItem) Name() string { return "dispensing:add-catalog-item" }

func (*AddCatalogItem) Description() string {
	return "Add a stocked frame or lens package to dispensing"
}

func (*AddCatalogItem) Run(ctx context.Context, terminal *console.Console) error {
	kind, err := terminal.Ask(ctx, "Catalog item type (frame or lens)", console.Required())
	if err != nil {
		return err
	}
	kind = strings.TrimSpace(kind)
	if kind != "frame" && kind != "lens" {
		return errors.New("enter frame or lens")
	}
	code, err := terminal.Ask(ctx, "Unique catalog code", console.Required())
	if err != nil {
		return err
	}
	name, err := terminal.Ask(ctx, "Display name (include coating for lens packages if applicable)", console.Required())
	if err != nil {
		return err
	}
	code, name = strings.TrimSpace(code), strings.TrimSpace(name)
	if code == "" || name == "" || len(code) > 32 || len(name) > 120 {
		return errors.New("enter a code of at most 32 bytes and a name of at most 120 bytes")
	}
	currency, err := terminal.Ask(ctx, "Currency (BWP, EUR, GBP, USD or ZAR)", console.Required())
	if err != nil {
		return err
	}
	currency = strings.ToUpper(strings.TrimSpace(currency))
	if !billing.SupportsCurrency(currency) {
		return errors.New("enter a supported invoice currency")
	}
	price, err := readCatalogNumber(ctx, terminal, "Price in minor units (for example, 5000 for 50.00)", 1, 999999999)
	if err != nil {
		return err
	}
	table := "dispensing_lens_packages"
	var stock int64
	values := db.Values{"code": code, "name": name, "currency": currency, "price_minor": price}
	if kind == "frame" {
		table = "dispensing_frames"
		stock, err = readCatalogNumber(ctx, terminal, "Units on hand", 0, 1000000)
		if err != nil {
			return err
		}
		values["on_hand"] = stock
	}
	if err := insertCatalog(ctx, table, values, stock, nil); err != nil {
		return err
	}
	terminal.Success("Dispensing catalog item added.")
	return nil
}

func readCatalogNumber(ctx context.Context, terminal *console.Console, prompt string, minimum, maximum int64) (int64, error) {
	text, err := terminal.Ask(ctx, prompt, console.Required())
	if err != nil {
		return 0, err
	}
	value, err := strconv.ParseInt(strings.TrimSpace(text), 10, 64)
	if err != nil || value < minimum || value > maximum {
		return 0, errors.New("enter a whole number in range")
	}
	return value, nil
}
