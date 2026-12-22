package users

import (
	"strconv"

	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/middleware"
	"go.laravel.com/rate"
	"go.laravel.com/routing"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"
)

func Register(router *routing.Router) {
	guests := router.Middleware(auth.RedirectIfAuthenticated{})
	guests.Get("/login", signIn).Name("login")
	guests.Post("/login", createSession).Name("login.store")
	guests.Get("/staff/setup", showStaffSetup).Name("staff.setup")
	guests.Post("/staff/setup", finishStaffSetup).Name("staff.setup.store")
	router.Get("/staff/recover", showStaffRecovery).Name("staff.recover")
	guests.Post("/staff/recover", finishStaffRecovery).Middleware(middleware.ThrottlePerMinute(10).WithBucket("staff-recovery")).Name("staff.recover.store")
	router.Middleware(auth.Authenticate{}).Post("/logout", destroySession).Name("logout")
	administration := StaffRoutes(router).Middleware(Require(AdminAccess))
	administration.Get("/administration/staff", indexStaff).Name("administration.staff.index")
	administration.Post("/administration/staff", storeStaff).Name("administration.staff.store")
	administration.Post("/administration/staff/import", storeStaffImport).Limits(web.Limits{Uploads: maxStaffCSVBytes + (16 << 10)}).Name("administration.staff.import")
	administration.Post("/administration/staff/setup-links", issueStaffSetupLinks).Name("administration.staff.setup-links")
	administration.Post("/administration/staff/{staff}/recovery", issueStaffRecovery).Name("administration.staff.recovery")
	administration.Post("/administration/staff/{staff}/activation", activateImportedStaff).Name("administration.staff.activation")
	administration.Post("/administration/staff/{staff}/access", updateStaffAccess).Name("administration.staff.access")
}

func signIn(*web.Request) *web.Response {
	return inertia.Render("features/users/page", nil)
}

type credentials struct {
	Email    string `json:"email" transform:"lowercase"`
	Password string `json:"password"`
}

func (form *credentials) Rules() validation.Rules {
	return validation.For(form,
		rule.Field(&form.Email, rule.Required, rule.Email, rule.Max(254)),
		rule.Field(&form.Password, rule.Required, rule.Max(72)),
	)
}

func createSession(request *web.Request) *web.Response {
	form, err := request.Validate[credentials]()
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.AttemptThrottled(request, form.Email, form.Password, false, rate.PerMinute(5)); err != nil {
		return web.Fail(err)
	}
	request.Session().Put(generationKey, strconv.FormatInt(CurrentUser(request).SessionGeneration, 10))
	return auth.RedirectIntendedRoute("dashboard")
}

func destroySession(request *web.Request) *web.Response {
	if err := auth.LogoutCurrentDevice(request); err != nil {
		return web.Fail(err)
	}
	inertia.ClearHistory(request)
	return web.RedirectRoute("login")
}
