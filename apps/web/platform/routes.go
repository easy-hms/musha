package platform

import (
	"net/http"
	"os"

	laravel "go.laravel.com"
	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/features/billing"
	"app/features/dashboard"
	"app/features/dispensing"
	"app/features/inventory"
	"app/features/lab"
	"app/features/patients"
	"app/features/prescriptions"
	"app/features/users"
	"app/features/visits"
	"app/features/welcome"
)

func webRoutes(router *routing.Router, _ *config.Config) {
	router.Get("/", func(*web.Request) *web.Response { return web.RedirectRoute("login") })
	welcome.Register(router)
	users.Register(router)
	users.RegisterSetup(router, os.Getenv("EASY_HMS_LOCAL_SETUP_TOKEN"))
	dashboard.Register(router)
	patients.Register(router, visits.CheckInPatient)
	visits.Register(router)
	prescriptions.Register(router)
	billing.Register(router)
	dispensing.Register(router)
	inventory.Register(router)
	lab.Register(router)

	router.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}

func apiRoutes(router *routing.Router, _ *config.Config) {
	router.Get("/version", func(*web.Request) *web.Response {
		return web.JSON(map[string]string{"laravel": laravel.Version})
	})
}
