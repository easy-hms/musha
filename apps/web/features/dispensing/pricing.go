package dispensing

import (
	"context"
	"database/sql"
	"errors"
	"strconv"
	"strings"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/routing"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/prescriptions"
)

type lensPackage struct {
	catalogItem
	Currency  string `json:"currency"`
	TintMinor int64  `json:"tintMinor"`
}

type lensBand struct {
	ID          uuid.UUID `json:"id"`
	LensID      uuid.UUID `json:"lensId"`
	MaxSphere   int64     `json:"maxSphere"`
	MaxCylinder int64     `json:"maxCylinder"`
	Price       int64     `json:"priceMinor" db:"price_minor"`
}

func lensBands() *db.Query {
	return db.Table("lens_price_bands").OrderBy("max_sphere").OrderBy("max_cylinder")
}

func maxOpticalPowers(issued *prescriptions.IssuedOptics) (sphere, cylinder int64) {
	for _, eye := range issued.Eyes {
		if eye.Sphere != nil {
			sphere = max(sphere, *eye.Sphere, -*eye.Sphere)
		}
		if eye.Cylinder != nil {
			cylinder = max(cylinder, *eye.Cylinder, -*eye.Cylinder)
		}
	}
	return sphere, cylinder
}

func bandPrice(fixed, sphere, cylinder int64, bands []lensBand) (int64, bool) {
	if len(bands) == 0 {
		return fixed, true
	}
	for _, band := range bands {
		if sphere <= band.MaxSphere && cylinder <= band.MaxCylinder {
			return band.Price, true
		}
	}
	return 0, false
}

func quoteOptions(ctx context.Context, currency string, issued *prescriptions.IssuedOptics) ([]lensPackage, error) {
	lenses, err := db.Table("dispensing_lens_packages").WhereEq("currency", currency).OrderBy("name").OrderBy("id").Get[lensPackage](ctx)
	if err != nil {
		return nil, err
	}
	bands, err := lensBands().Join("dispensing_lens_packages", "dispensing_lens_packages.id", "=", "lens_price_bands.lens_id").
		WhereEq("dispensing_lens_packages.currency", currency).Select("lens_price_bands.*").Get[lensBand](ctx)
	if err != nil {
		return nil, err
	}
	byLens := make(map[uuid.UUID][]lensBand)
	for _, band := range bands {
		byLens[band.LensID] = append(byLens[band.LensID], band)
	}
	sphere, cylinder := maxOpticalPowers(issued)
	available := make([]lensPackage, 0, len(lenses))
	for _, lens := range lenses {
		if price, eligible := bandPrice(lens.Price, sphere, cylinder, byLens[lens.ID]); eligible {
			lens.Price = price
			available = append(available, lens)
		}
	}
	return available, nil
}

func registerPricing(admin *routing.Router) {
	const path = "/administration/catalog/lenses/{lens}/pricing"
	admin.Get(path, showPricing).Name("administration.pricing.show")
	admin.Post(path+"/bands", storePriceBand).Name("administration.pricing.bands.store")
	admin.Delete(path+"/bands/{band}", destroyPriceBand).Name("administration.pricing.bands.destroy")
	admin.Post(path+"/tint", updateTint).Name("administration.pricing.tint.update")
}

func pricingID(request *web.Request, parameter string) uuid.UUID {
	identifier, _ := uuid.Parse(request.PathValue(parameter))
	return identifier
}

func showPricing(request *web.Request) *web.Response {
	identifier := pricingID(request, "lens")
	item, err := db.Table("dispensing_lens_packages").WhereEq("id", identifier).First[lensPackage](request)
	if errors.Is(err, sql.ErrNoRows) {
		return web.Abort(404)
	}
	if err != nil {
		return web.Fail(err)
	}
	bands, err := lensBands().WhereEq("lens_id", identifier).Get[lensBand](request)
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/dispensing/pricing/page", inertia.Props{"lens": item, "bands": bands})
}

type bandInput struct {
	Sphere   string `json:"sphere"`
	Cylinder string `json:"cylinder"`
	Price    string `json:"price"`
}

func (input *bandInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Sphere, rule.Required, rule.Regex(`^[0-9]{1,2}(\.[0-9]{1,2})?$`)),
		rule.Field(&input.Cylinder, rule.Required, rule.Regex(`^[0-9]{1,2}(\.[0-9]{1,2})?$`)),
		rule.Field(&input.Price, rule.Required, rule.Regex(`^[0-9]{1,7}(\.[0-9]{1,2})?$`)))
}

func hundredths(value string) int64 {
	whole, fraction, _ := strings.Cut(value, ".")
	units, _ := strconv.ParseInt(whole+fraction+strings.Repeat("0", 2-len(fraction)), 10, 64)
	return units
}

func storePriceBand(request *web.Request) *web.Response {
	input, err := request.Validate[bandInput]()
	if err != nil {
		return web.Fail(err)
	}
	price := hundredths(input.Price)
	if price < 1 {
		return web.Invalid("price", "Enter a price above zero.")
	}
	identifier := pricingID(request, "lens")
	exists, err := db.Table("dispensing_lens_packages").WhereEq("id", identifier).Exists(request)
	if err != nil {
		return web.Fail(err)
	}
	if !exists {
		return web.Abort(404)
	}
	_, err = db.Exec(request, `INSERT INTO lens_price_bands (id, lens_id, max_sphere, max_cylinder, price_minor) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT (lens_id, max_sphere, max_cylinder) DO UPDATE SET price_minor = excluded.price_minor`,
		uuid.NewV7(), identifier, hundredths(input.Sphere), hundredths(input.Cylinder), price)
	return pricingResponse(request, identifier, err, "Lens price band saved.")
}

func destroyPriceBand(request *web.Request) *web.Response {
	identifier := pricingID(request, "lens")
	count, err := db.Table("lens_price_bands").WhereEq("lens_id", identifier).WhereEq("id", pricingID(request, "band")).Delete(request)
	if err == nil && count != 1 {
		return web.Abort(404)
	}
	return pricingResponse(request, identifier, err, "Lens price band removed.")
}

type tintInput struct {
	Price string `json:"tintPrice"`
}

func (input *tintInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Price, rule.Required, rule.Regex(`^[0-9]{1,7}(\.[0-9]{1,2})?$`)))
}

func updateTint(request *web.Request) *web.Response {
	input, err := request.Validate[tintInput]()
	if err != nil {
		return web.Fail(err)
	}
	identifier := pricingID(request, "lens")
	count, err := db.Table("dispensing_lens_packages").WhereEq("id", identifier).Update(request, db.Values{"tint_minor": hundredths(input.Price)})
	if err == nil && count != 1 {
		return web.Abort(404)
	}
	return pricingResponse(request, identifier, err, "Tint surcharge saved.")
}

func pricingResponse(request *web.Request, identifier uuid.UUID, err error, notice string) *web.Response {
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", notice)
	return web.RedirectRoute("administration.pricing.show", identifier)
}
