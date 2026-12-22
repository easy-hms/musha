package welcome

import (
	laravel "go.laravel.com"
	"go.laravel.com/inertia"
	"go.laravel.com/routing"
	"go.laravel.com/web"
)

func Register(router *routing.Router) {
	router.Get("/welcome", show).Name("welcome.show")
}

func show(request *web.Request) *web.Response {
	return inertia.Render("features/welcome/page", inertia.Props{"laravelVersion": laravel.Version})
}
