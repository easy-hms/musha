package prescriptions

import (
	"context"
	"database/sql"
	"errors"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/routing"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/optometry"
	"app/features/patients"
	"app/features/users"
	"app/features/visits"
)

func Register(router *routing.Router) {
	staff := users.StaffRoutes(router)
	staff.Get("/visits/{visit}/prescription", show).Middleware(users.Require(users.ViewClinicalVisit)).Name("visits.prescription.show")
	staff.Get("/visits/{visit}/prescription/{prescription}/print", printIssued).Middleware(users.Require(users.ViewClinicalVisit)).Name("visits.prescription.print")
	staff.Post("/visits/{visit}/prescription", store).Middleware(users.Require(issuePrescription)).Name("visits.prescription.store")
}

func issuePrescription(ctx context.Context, user *users.User) error {
	return users.ViewClinicalVisit(ctx, user)
}

type prescription struct {
	ID             uuid.UUID  `json:"id"`
	Number         int64      `json:"number"`
	Instructions   *string    `json:"instructions"`
	Version        int64      `json:"version"`
	IssuedAt       *time.Time `json:"issuedAt" db:"issued_at"`
	IssuedBy       *string    `json:"issuedBy" db:"issued_by_name"`
	SupersedesID   *uuid.UUID `json:"supersedesId" db:"supersedes_id"`
	Supersedes     *int64     `json:"supersedesNumber" db:"supersedes_number"`
	RevisionReason *string    `json:"revisionReason" db:"revision_reason"`
	RevisionKind   *string    `json:"revisionKind" db:"revision_kind"`
}

type eyeValues struct {
	Eye      string `json:"eye"`
	Sphere   *int64 `json:"sphereHundredths" db:"sphere_hundredths"`
	Cylinder *int64 `json:"cylinderHundredths" db:"cylinder_hundredths"`
	Axis     *int64 `json:"axis"`
	Add      *int64 `json:"addHundredths" db:"add_hundredths"`
}

type eyeInput struct {
	Sphere   *string `json:"sphere"`
	Cylinder *string `json:"cylinder"`
	Axis     *int64  `json:"axis"`
	Add      *string `json:"add"`
}

func (input *eyeInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Sphere, optometry.PowerRule()),
		rule.Field(&input.Cylinder, optometry.PowerRule()), rule.Field(&input.Axis, rule.Between(0, 180)),
		rule.Field(&input.Add, optometry.PowerRule()))
}

type prescriptionInput struct {
	Version        int64     `json:"version"`
	Intent         string    `json:"intent"`
	Instructions   *string   `json:"instructions"`
	Right          eyeInput  `json:"right"`
	Left           eyeInput  `json:"left"`
	SupersedesID   uuid.UUID `json:"supersedesId"`
	RevisionReason string    `json:"revisionReason"`
}

func (input *prescriptionInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Version, rule.Required, rule.Min(0)),
		rule.Field(&input.Intent, rule.Required, rule.In("draft", "issue", "replace", "reissue")),
		rule.Field(&input.Instructions, rule.Max(2000)), rule.Field(&input.RevisionReason, rule.Max(1000)))
}

func show(request *web.Request) *web.Response {
	visit, examID, failure := finalizedSource(request)
	if failure != nil {
		return failure
	}
	patient, err := model.Find[patients.Patient](request, *visit.PatientID)
	if err != nil {
		return web.Fail(err)
	}
	var record *prescription
	var eyes []eyeValues
	var history []prescriptionHistory
	err = db.Transaction(request, func(ctx context.Context) error {
		saved, err := prescriptionsForExam(examID).OrderByDesc("prescriptions.id").First[prescription](ctx)
		if errors.Is(err, sql.ErrNoRows) {
			eyes, err = db.Table("optometry_exam_readings").WhereEq("exam_id", examID).
				WhereEq("kind", "subjective").WhereEq("not_measured", false).Get[eyeValues](ctx)
			return err
		}
		if err != nil {
			return err
		}
		record = &saved
		history, err = historyForExam(ctx, examID, saved.ID)
		if err != nil {
			return err
		}
		eyes, err = db.Table("prescription_eyes").WhereEq("prescription_id", saved.ID).Get[eyeValues](ctx)
		return err
	})
	if err != nil {
		return web.Fail(err)
	}
	progress, err := visits.ReadProgress(request, visit.ID)
	if err != nil {
		return web.Fail(err)
	}
	return inertia.Render("features/prescriptions/page", inertia.Props{"visitId": visit.ID, "visitNumber": visit.Number, "patient": patient, "prescription": record, "eyes": eyes, "history": history, "progress": progress})
}

func store(request *web.Request) *web.Response {
	visit, examID, failure := finalizedSource(request)
	if failure != nil {
		return failure
	}
	input, err := request.Validate[prescriptionInput]()
	if err != nil {
		return web.Fail(err)
	}
	revision := input.Intent == "replace" || input.Intent == "reissue"
	issue := input.Intent == "issue" || input.Intent == "replace"
	eyes := []eyeValues{input.Right.values("right"), input.Left.values("left")}
	if issue {
		var invalid validation.Errors
		if eyes[0].Sphere == nil && eyes[1].Sphere == nil {
			invalid.Add("review", "Enter a sphere value for at least one eye before issuing. Enter zero explicitly when intended.")
		}
		for _, eye := range eyes {
			if eye.hasData() && eye.Sphere == nil {
				invalid.Add(eye.Eye+".sphere", "Enter sphere for this eye, or leave all its fields blank.")
			}
			if eye.Cylinder != nil && *eye.Cylinder != 0 && eye.Axis == nil {
				invalid.Add(eye.Eye+".axis", "Enter axis for a nonzero cylinder.")
			}
		}
		if len(invalid) > 0 {
			return web.InvalidErrors(invalid)
		}
	}
	actorID := users.CurrentUser(request).ID
	if revision {
		err = revise(request, examID, actorID, input, eyes)
	} else {
		err = save(request, examID, actorID, input, eyes)
	}
	if errors.Is(err, errRevisionReason) {
		return web.Invalid("revisionReason", err.Error())
	}
	if errors.Is(err, errUnchanged) {
		return web.Invalid("review", err.Error())
	}
	if errors.Is(err, errChanged) {
		return web.Invalid("version", err.Error())
	}
	if err != nil {
		return web.Fail(err)
	}
	if revision {
		inertia.Flash(request, "notice", "New prescription issued. The previous prescription remains in history.")
	} else if issue {
		inertia.Flash(request, "notice", "Prescription issued.")
	} else {
		inertia.Flash(request, "notice", "Prescription draft saved.")
	}
	return web.RedirectRoute("visits.prescription.show", visit.ID)
}

var errChanged = errors.New("The prescription has changed or was issued. Reload the saved record.")

func save(ctx context.Context, examID, actorID uuid.UUID, input prescriptionInput, eyes []eyeValues) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		values := db.Values{"version": input.Version + 1, "instructions": input.Instructions, "recorded_by": actorID}
		if input.Intent == "issue" {
			values["issued_at"], values["issued_by"] = time.Now().UTC(), actorID
		}
		table := db.Table("prescriptions")
		query := table.WhereEq("exam_id", examID).WhereNull("supersedes_id")
		var count int64
		var err error
		if input.Version == 0 {
			values["id"], values["number"], values["exam_id"] = uuid.NewV7(), clinic.NextNumber("prescriptions"), examID
			count, err = table.InsertOrIgnore(ctx, values)
		} else {
			count, err = query.WhereEq("version", input.Version).WhereNull("issued_at").Update(ctx, values)
		}
		if err != nil {
			return err
		}
		if count != 1 {
			return errChanged
		}
		identifier, err := query.Value[uuid.UUID](ctx, "id")
		if err != nil {
			return err
		}
		if _, err := db.Table("prescription_eyes").WhereEq("prescription_id", identifier).Delete(ctx); err != nil {
			return err
		}
		return insertEyes(ctx, identifier, eyes)
	})
}

func insertEyes(ctx context.Context, identifier uuid.UUID, eyes []eyeValues) error {
	for _, eye := range eyes {
		if !eye.hasData() {
			continue
		}
		if err := db.Table("prescription_eyes").Insert(ctx, db.Values{
			"id": uuid.NewV7(), "prescription_id": identifier, "eye": eye.Eye, "sphere_hundredths": eye.Sphere,
			"cylinder_hundredths": eye.Cylinder, "axis": eye.Axis, "add_hundredths": eye.Add,
		}); err != nil {
			return err
		}
	}
	return nil
}

func (input eyeInput) values(eye string) eyeValues {
	return eyeValues{Eye: eye, Sphere: optometry.PowerHundredths(input.Sphere), Cylinder: optometry.PowerHundredths(input.Cylinder),
		Axis: input.Axis, Add: optometry.PowerHundredths(input.Add)}
}

func (eye eyeValues) hasData() bool {
	return eye.Sphere != nil || eye.Cylinder != nil || eye.Axis != nil || eye.Add != nil
}

func finalizedSource(request *web.Request) (visits.Visit, uuid.UUID, *web.Response) {
	visit, err := model.FromRoute[visits.Visit](request)
	if err != nil {
		return visit, uuid.UUID{}, web.Fail(err)
	}
	if visit.PatientID == nil {
		return visit, uuid.UUID{}, web.Abort(409)
	}
	examID, err := db.Table("optometry_exams").WhereEq("visit_id", visit.ID).WhereNotNull("finalized_at").Value[uuid.UUID](request, "id")
	if errors.Is(err, sql.ErrNoRows) {
		return visit, uuid.UUID{}, web.Abort(409)
	}
	if err != nil {
		return visit, uuid.UUID{}, web.Fail(err)
	}
	return visit, examID, nil
}
