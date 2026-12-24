package prescriptions

import (
	"database/sql"
	"errors"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/patients"
)

func printIssued(request *web.Request) *web.Response {
	visit, examID, failure := finalizedSource(request)
	if failure != nil {
		return failure
	}
	identifier, err := clinic.PathID(request, "prescription")
	if err != nil {
		return web.Fail(err)
	}
	issued, err := prescriptionsForExam(examID).WhereEq("prescriptions.id", identifier).
		WhereNotNull("prescriptions.issued_at").First[prescription](request)
	if errors.Is(err, sql.ErrNoRows) {
		return web.Abort(404)
	}
	if err != nil {
		return web.Fail(err)
	}
	patient, err := model.Find[patients.Patient](request, *visit.PatientID)
	if err != nil {
		return web.Fail(err)
	}
	eyes, err := db.Table("prescription_eyes").WhereEq("prescription_id", issued.ID).Get[eyeValues](request)
	if err != nil {
		return web.Fail(err)
	}
	superseded, err := db.Table("prescriptions").WhereEq("supersedes_id", issued.ID).Exists(request)
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("ui/clinical-document", inertia.Props{
		"kind": "prescription", "recordNumber": issued.Number, "visitId": visit.ID, "issuedAt": issued.IssuedAt,
		"issuer": issued.IssuedBy, "patientName": patient.FirstName + " " + patient.LastName, "birthDate": patient.BirthDate,
		"eyes": eyes, "instructions": issued.Instructions, "superseded": superseded,
	})
}
