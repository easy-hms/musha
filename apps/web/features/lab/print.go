package lab

import (
	"database/sql"
	"encoding/json"
	"errors"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/features/visits"
)

func printOrder(request *web.Request) *web.Response {
	visit, err := model.FromRoute[visits.Visit](request)
	if err != nil {
		return web.Fail(err)
	}
	query := workspaceOrder(visit.ID)
	if value := request.URL.Query().Get("order"); value != "" {
		identifier, err := uuid.Parse(value)
		if err != nil {
			return web.Abort(404)
		}
		query = query.WhereEq("lab_orders.id", identifier)
	}
	saved, err := query.Select("lab_orders.id", "lab_orders.number", "lab_orders.frame_label", "lab_orders.lens_label", "lab_orders.fitting").
		Where("lab_orders.fulfillment_status", "<>", "cancelled").WhereNull("lab_orders.handed_over_at").First[struct {
		ID      uuid.UUID
		Number  int64
		Frame   string `db:"frame_label"`
		Lens    string `db:"lens_label"`
		Fitting string
	}](request)
	if errors.Is(err, sql.ErrNoRows) {
		return web.Abort(404)
	}
	if err != nil {
		return web.Fail(err)
	}
	eyes, err := db.Table("lab_order_eyes").WhereEq("lab_order_id", saved.ID).Get[optics](request)
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/lab/print/page", inertia.Props{
		"visitId": visit.ID, "orderNumber": saved.Number, "frame": saved.Frame, "lens": saved.Lens,
		"fitting": json.RawMessage(saved.Fitting), "eyes": eyes,
	})
}
