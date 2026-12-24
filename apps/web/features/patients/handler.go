package patients

import (
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/features/users"
)

func Register(router *routing.Router, checkIn checkInPatient) {
	staff := users.StaffRoutes(router)
	registerMaintenance(staff)
	registerIntakeMaintenance(staff)
	editors := staff.Middleware(users.Require(editPatient))
	schedulers := staff.Middleware(users.Require(manageAppointments))
	staff.Get("/patients", index).Name("patients.index")
	staff.Get("/appointments", schedule).Name("appointments.index")
	editors.Get("/patients/new", create).Name("patients.create")
	staff.Get("/patients/{patient}", show).Name("patients.show")
	editors.Get("/patients/{patient}/edit", edit).Name("patients.edit")
	editors.Patch("/patients/{patient}", update).Name("patients.update")
	staff.Get("/patients/{patient}/appointments", appointmentsIndex).Name("patients.appointments.index")
	schedulers.Get("/patients/{patient}/appointments/new", appointmentCreate).Name("patients.appointments.create")
	schedulers.Post("/patients/{patient}/appointments", appointmentStore).Name("patients.appointments.store")
	schedulers.Post("/patients/{patient}/appointments/{appointment}/cancel", appointmentCancel).Name("patients.appointments.cancel")
	schedulers.Get("/patients/{patient}/appointments/{appointment}/reschedule", appointmentRescheduleForm).Name("patients.appointments.reschedule-form")
	schedulers.Post("/patients/{patient}/appointments/{appointment}/reschedule", appointmentReschedule).Name("patients.appointments.reschedule")
	schedulers.Post("/patients/{patient}/appointments/{appointment}/no-show", appointmentNoShow).Name("patients.appointments.no-show")
	schedulers.Get("/patients/{patient}/recalls/{exam}/booking", recallBookingForm).Name("patients.recalls.booking-form")
	schedulers.Post("/patients/{patient}/recalls/{exam}/booking", recallBook).Name("patients.recalls.book")
	staff.Get("/patients/{patient}/visits", visitsIndex).Name("patients.visits.index")
	staff.Post("/patients/query", queryDirectory).Name("patients.query")
	editors.Post("/patients/matches", findMatches).Name("patients.matches")
	editors.Post("/patients", store(checkIn)).Name("patients.store")
	editors.Post("/patients/{patient}/coverages", addCoverage).Name("patients.coverages.store")
	editors.Post("/patients/{patient}/referrals", addReferral).Name("patients.referrals.store")
}

func index(request *web.Request) *web.Response {
	directory, err := listPatients(request, directoryQuery{Page: 1, Size: 10, Sort: "number", Desc: true, Status: "all"})
	if err != nil {
		return web.Fail(err)
	}
	summary, err := summarizeDirectory(request)
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/patients/page", inertia.Props{"directory": directory, "summary": summary})
}

func create(request *web.Request) *web.Response {
	return inertia.Render("features/patients/onboarding/page", inertia.Props{"today": ClinicNow(request).Format(time.DateOnly)})
}

func show(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	coverages, err := intakeRecords("patient_coverages", patient.ID).Select("patient_coverages.*").
		SelectExists(successor("patient_coverages"), "superseded").OrderByDesc("id").Get[coverageRecord](request)
	if err != nil {
		return web.Fail(err)
	}
	canViewReferral, err := auth.Can(request, viewReferralReason)
	if err != nil {
		return web.Fail(err)
	}
	canViewVisit, err := auth.Can(request, users.ViewClinicalVisit)
	if err != nil {
		return web.Fail(err)
	}
	columns := []string{"id", "source", "referrer", "referral_date", "visit_id", "supersedes_id"}
	var documents []referralDocument
	if canViewReferral {
		columns = append(columns, "reason", "correction_reason")
		documents, err = referralDocuments(patient.ID).Select("referral_documents.id", "referral_id", "name").OrderBy("referral_documents.id").Get[referralDocument](request)
		if err != nil {
			return web.Fail(err)
		}
	}
	referrals, err := intakeRecords("patient_referrals", patient.ID).Select(columns...).SelectExists(successor("patient_referrals"), "superseded").
		SelectRaw("(SELECT number FROM visits WHERE visits.id = patient_referrals.visit_id) AS visit_number").
		OrderByDesc("id").Get[referralRecord](request)
	if err != nil {
		return web.Fail(err)
	}
	var mergedIntoNumber *int64
	if patient.MergedIntoID != nil {
		number, err := db.Table("patients").WhereEq("id", *patient.MergedIntoID).Value[int64](request, "number")
		if err != nil {
			return web.Fail(err)
		}
		mergedIntoNumber = &number
	}
	activity, err := summarizeActivity(request, patient.ID)
	if err != nil {
		return web.Fail(err)
	}
	changes, err := recentDemographicsChanges(request, patient.ID)
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/patients/profile/page", inertia.Props{
		"patient": patient, "phone": patient.Phone, "email": patient.Email,
		"coverages": coverages, "referrals": referrals, "canViewVisit": canViewVisit, "today": ClinicNow(request).Format(time.DateOnly),
		"documents": documents, "canManageReferral": canViewReferral, "mergedIntoNumber": mergedIntoNumber,
		"activity": activity, "demographicsChanges": changes,
	})
}
