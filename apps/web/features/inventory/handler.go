package inventory

import (
	"context"
	"database/sql"
	"errors"
	"strconv"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/routing"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/users"
)

func Register(router *routing.Router) {
	admin := users.StaffRoutes(router).Middleware(users.Require(users.AdminAccess))
	admin.Get("/administration/catalog/frames/{frame}/stock", show).Name("administration.stock.show")
	admin.Post("/administration/catalog/frames/{frame}/stock", store).Name("administration.stock.store")
	admin.Post("/administration/catalog/frames/{frame}/threshold", updateThreshold).Name("administration.stock.threshold")
}

type frameBalance struct {
	ID                uuid.UUID `json:"id"`
	Name              string    `json:"name"`
	Code              string    `json:"code"`
	OnHand            int64     `json:"onHand"`
	Reserved          int64     `json:"reserved"`
	StockVersion      int64     `json:"version"`
	LowStockThreshold int64     `json:"threshold"`
}

type historyRow struct {
	ID            uuid.UUID  `json:"id"`
	Kind          string     `json:"kind"`
	Reason        string     `json:"reason"`
	Actor         *string    `json:"actor"`
	OrderID       *uuid.UUID `json:"orderId"`
	OrderNumber   *int64     `json:"orderNumber" db:"order_number"`
	OnHandDelta   int64      `json:"onHandDelta"`
	ReservedDelta int64      `json:"reservedDelta"`
	OnHandAfter   int64      `json:"onHandAfter"`
	ReservedAfter int64      `json:"reservedAfter"`
	RecordedAt    time.Time  `json:"recordedAt"`
}

func frameID(request *web.Request) uuid.UUID {
	identifier, _ := uuid.Parse(request.PathValue("frame"))
	return identifier
}

func show(request *web.Request) *web.Response {
	identifier := frameID(request)
	page, _ := strconv.Atoi(request.URL.Query().Get("page"))
	var balance frameBalance
	var rows []historyRow
	var pages int
	err := db.Transaction(request, func(ctx context.Context) error {
		var err error
		balance, err = db.Table("dispensing_frames").WhereEq("id", identifier).First[frameBalance](ctx)
		if err != nil {
			return err
		}
		history := db.Table("frame_stock_movements").WhereEq("frame_id", identifier)
		count, err := history.Count(ctx)
		if err != nil {
			return err
		}
		pages = max(1, (count+19)/20)
		page = min(max(page, 1), pages)
		rows, err = history.LeftJoin("users", "users.id", "=", "frame_stock_movements.actor_id").
			Select("frame_stock_movements.*", "users.name as actor").
			SelectRaw("(SELECT number FROM dispensing_orders WHERE dispensing_orders.id = frame_stock_movements.order_id) AS order_number").OrderByDesc("frame_stock_movements.id").ForPage(page, 20).Get[historyRow](ctx)
		return err
	})
	if errors.Is(err, sql.ErrNoRows) {
		return web.Abort(404)
	}
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/inventory/page", inertia.Props{"frame": balance, "rows": rows, "page": page, "pages": pages})
}

type stockInput struct {
	Kind    string `json:"kind"`
	Version int64  `json:"version"`
	Units   *int64 `json:"units"`
	Reason  string `json:"reason"`
}

func (input *stockInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Kind, rule.Required, rule.In("count", "adjustment")),
		rule.Field(&input.Version, rule.Required, rule.Min(1)), rule.Field(&input.Units, rule.Between(-1000000, 1000000)),
		rule.Field(&input.Reason, rule.Required, rule.Max(500)))
}

func store(request *web.Request) *web.Response {
	input, err := request.Validate[stockInput]()
	if err != nil {
		return web.Fail(err)
	}
	if input.Units == nil || (input.Kind == "count" && *input.Units < 0) || (input.Kind == "adjustment" && *input.Units == 0) {
		return web.Invalid("units", "Enter a nonnegative count or a nonzero adjustment.")
	}
	reason := strings.TrimSpace(input.Reason)
	if reason == "" {
		return web.Invalid("reason", "Enter a reason for this stock movement.")
	}
	identifier, actor := frameID(request), users.CurrentUser(request).ID
	err = db.TransactionWithAttempts(request, 3, func(ctx context.Context) error {
		balance, err := db.Table("dispensing_frames").WhereEq("id", identifier).First[frameBalance](ctx)
		if err != nil {
			return err
		}
		delta := *input.Units
		if input.Kind == "count" {
			delta -= balance.OnHand
		}
		return change(ctx, identifier, input.Version, movement{kind: input.Kind, reason: reason, onHand: delta, actorID: &actor})
	})
	if errors.Is(err, ErrBalance) {
		return web.Invalid("units", err.Error())
	}
	if errors.Is(err, sql.ErrNoRows) {
		return web.Abort(404)
	}
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", "Stock movement recorded.")
	return web.RedirectRoute("administration.stock.show", identifier)
}

type thresholdInput struct {
	Threshold *int64 `json:"threshold"`
}

func (input *thresholdInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Threshold, rule.Min(0), rule.Max(1000000)))
}

func updateThreshold(request *web.Request) *web.Response {
	input, err := request.Validate[thresholdInput]()
	if err != nil {
		return web.Fail(err)
	}
	if input.Threshold == nil {
		return web.Invalid("threshold", "Enter a threshold, including zero to flag only unavailable stock.")
	}
	identifier := frameID(request)
	count, err := db.Table("dispensing_frames").WhereEq("id", identifier).Update(request, db.Values{"low_stock_threshold": *input.Threshold})
	if err != nil {
		return web.Fail(err)
	}
	if count != 1 {
		return web.Abort(404)
	}
	inertia.Flash(request, "notice", "Low-stock threshold saved.")
	return web.RedirectRoute("administration.stock.show", identifier)
}
