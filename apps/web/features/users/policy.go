package users

import (
	"context"
	"slices"

	"go.laravel.com/auth"
	"go.laravel.com/routing"
	"go.laravel.com/web"
)

var staffRoles = []string{Staff, Clinician, Admin}

func (user User) activeStaff() bool {
	return user.DisabledAt == nil && !user.PasswordSetupRequired && slices.Contains(staffRoles, user.Role)
}

func StaffAccess(_ context.Context, user *User) error {
	return auth.Allow(user.activeStaff())
}

func ViewClinicalVisit(_ context.Context, user *User) error {
	return auth.Allow(user.activeStaff() && user.Role == Clinician)
}

func AdminAccess(_ context.Context, user *User) error {
	return auth.Allow(user.activeStaff() && user.Role == Admin)
}

func StaffRoutes(router *routing.Router) *routing.Router {
	return router.Middleware(auth.Authenticate{}, Require(StaffAccess))
}

func Require(ability auth.Ability[User]) web.MiddlewareFunc {
	return func(request *web.Request, next web.Next) *web.Response {
		if err := auth.Authorize(request, ability); err != nil {
			return web.Fail(err)
		}
		return next(request)
	}
}
