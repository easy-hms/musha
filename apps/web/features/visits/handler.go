package visits

import (
	"context"
	"database/sql"
	"errors"

	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/routing"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/optometry"
	"app/features/patients"
	"app/features/users"
)

func Register(router *routing.Router) {
	optometry.RegisterFollowUp(router)
	staff := users.StaffRoutes(router)
	staff.Get("/visits", index).Name("dashboard")
	staff.Post("/visits/query", queryQueue).Name("visits.query")
	staff.Post("/patients/{patient}/check-in", checkIn).Middleware(users.Require(checkInPatient)).Name("patients.check-in")
	staff.Post("/patients/{patient}/appointments/{appointment}/check-in", checkInBooking).Middleware(users.Require(checkInPatient)).Name("patients.appointments.check-in")
	staff.Get("/visits/{visit}", show).Middleware(users.Require(users.ViewClinicalVisit)).Name("visits.show")
	staff.Post("/visits/{visit}/exam", saveExam).Middleware(users.Require(optometry.EditExam)).Name("visits.exam.save")
	staff.Post("/visits/{visit}/complete-consultation", complete).Middleware(users.Require(closeConsultation)).Name("visits.complete-consultation")
}

func show(request *web.Request) *web.Response {
	visit, err := model.FromRoute[Visit](request)
	if err != nil {
		return web.Fail(err)
	}
	exam, err := optometry.ForVisit(request, visit.ID)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return web.Fail(err)
	}
	var patient *patients.Patient
	var previous *optometry.PreviousExam
	if visit.PatientID != nil {
		record, err := model.Find[patients.Patient](request, *visit.PatientID)
		if err != nil {
			return web.Fail(err)
		}
		patient = &record
		previous, err = optometry.PreviousFinalized(request, record.ID, visit.ID)
		if err != nil {
			return web.Fail(err)
		}
	}
	finalized := exam.FinalizedAt != nil
	var followUp *optometry.FollowUp
	if finalized && patient != nil {
		record, err := optometry.FollowUpForExam(request, exam.ID)
		if err != nil {
			return web.Fail(err)
		}
		followUp = &record
	}
	canEdit, err := auth.Can(request, optometry.EditExam)
	if err != nil {
		return web.Fail(err)
	}
	canClose, err := auth.Can(request, closeConsultation)
	if err != nil {
		return web.Fail(err)
	}
	progress, err := ReadProgress(request, visit.ID)
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/visits/page", inertia.Props{
		"progress": progress,
		"visit":    visit, "patient": patient, "exam": exam, "previousExam": previous, "followUp": followUp,
		"canEditExam": canEdit && visit.canCompleteConsultation() && !finalized && exam.Version > 0,
		"canComplete": canClose && finalized && visit.canCompleteConsultation(),
	})
}

func saveExam(request *web.Request) *web.Response {
	visit, err := model.FromRoute[Visit](request)
	if err != nil {
		return web.Fail(err)
	}
	form, err := request.Validate[optometry.ExamInput]()
	if err != nil {
		return web.Fail(err)
	}
	if !visit.canCompleteConsultation() {
		return web.Invalid("examVersion", "This visit no longer accepts exam changes.")
	}
	if invalid := form.CheckDetails(); len(invalid) != 0 {
		return web.InvalidErrors(invalid)
	}
	err = optometry.Save(request, visit.ID, users.CurrentUser(request).ID, form)
	if errors.Is(err, optometry.ErrExamChanged) {
		return web.Invalid("examVersion", err.Error())
	}
	if errors.Is(err, optometry.ErrEmptyExam) {
		return web.Invalid("review", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	if form.Intent == "finalize" {
		inertia.Flash(request, "notice", "Exam finalized. You can now complete the consultation.")
	} else {
		inertia.Flash(request, "notice", "Exam draft saved.")
	}
	return web.RedirectRoute("visits.show", &visit)
}

type completionForm struct {
	Version int64 `json:"version"`
}

func (form *completionForm) Rules() validation.Rules {
	return validation.For(form, rule.Field(&form.Version, rule.Required, rule.Min(1)))
}

func complete(request *web.Request) *web.Response {
	visit, err := model.FromRoute[Visit](request)
	if err != nil {
		return web.Fail(err)
	}
	form, err := request.Validate[completionForm]()
	if err != nil {
		return web.Fail(err)
	}
	err = completeConsultation(request, visit.ID, users.CurrentUser(request).ID, form.Version)
	if errors.Is(err, errVisitChanged) || errors.Is(err, errExamRequired) {
		return web.Invalid("version", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", "Consultation completed.")
	return web.RedirectRoute("visits.show", &visit)
}

func checkInPatient(ctx context.Context, user *users.User) error { return users.StaffAccess(ctx, user) }

func closeConsultation(ctx context.Context, user *users.User) error {
	return users.ViewClinicalVisit(ctx, user)
}
