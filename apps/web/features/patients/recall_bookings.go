package patients

import (
	"context"
	"errors"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/users"
)

type recallBooking struct {
	ExamID uuid.UUID `json:"examId" db:"id"`
	Date   string    `json:"date" db:"recall_date"`
}

func unbookedRecalls(patientID uuid.UUID) *db.Query {
	return db.Table("optometry_exams as exam").Join("visits", "visits.id", "=", "exam.visit_id").
		WhereEq("visits.patient_id", patientID).WhereNotNull("exam.finalized_at").WhereNotNull("exam.recall_date").
		WhereNotExists(db.Table("patient_appointments").WhereRaw("recall_exam_id = exam.id")).
		Select("exam.id", "exam.recall_date")
}

func recallBookingForm(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	if patient.ArchivedAt != nil {
		return web.Abort(409)
	}
	examID, err := clinic.PathID(request, "exam")
	if err != nil {
		return web.Fail(err)
	}
	recall, err := unbookedRecalls(patient.ID).WhereEq("exam.id", examID).First[recallBooking](request)
	if err != nil {
		return bookingFailure(err)
	}
	return renderBooking(request, patient, inertia.Props{"recall": recall})
}

func recallBook(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	examID, err := clinic.PathID(request, "exam")
	if err != nil {
		return web.Fail(err)
	}
	form, err := request.Validate[appointmentForm]()
	if err != nil {
		return web.Fail(err)
	}
	if !validAppointmentTime(request, form.StartsAt) {
		return web.Invalid("startsAt", "Enter a valid appointment date and time that is not in the past.")
	}
	actor := users.CurrentUser(request).ID
	err = activePatientWrite(request, patient.ID, func(ctx context.Context) error {
		alreadyBooked, err := appointments(patient.ID).WhereEq("recall_exam_id", examID).Exists(ctx)
		if err != nil || alreadyBooked {
			return err
		}
		if _, err := unbookedRecalls(patient.ID).WhereEq("exam.id", examID).First[recallBooking](ctx); err != nil {
			return err
		}
		return db.Table("patient_appointments").Insert(ctx, db.Values{
			"id": uuid.NewV7(), "patient_id": patient.ID, "recall_exam_id": examID, "starts_at": form.StartsAt,
			"scheduled_by": actor, "created_at": ClinicNow(ctx).UTC(),
		})
	})
	if err != nil {
		if errors.Is(err, ErrInactivePatient) {
			return patientWriteFailure(err)
		}
		return bookingFailure(err)
	}
	inertia.Flash(request, "notice", "Recall linked to a booking.")
	return web.RedirectRoute("patients.appointments.index", patient.ID)
}
