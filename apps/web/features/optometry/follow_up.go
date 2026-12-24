package optometry

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/routing"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/users"
)

type Amendment struct {
	ID         uuid.UUID `json:"id"`
	Section    string    `json:"section"`
	Correction string    `json:"correction"`
	Reason     string    `json:"reason"`
	Signer     string    `json:"signer"`
	CreatedAt  time.Time `json:"createdAt" db:"created_at"`
}

type OutgoingReferral struct {
	ID        uuid.UUID `json:"id"`
	Number    int64     `json:"number"`
	Recipient string    `json:"recipient"`
	Urgency   string    `json:"urgency"`
	Reason    string    `json:"reason"`
	Signer    string    `json:"signer"`
	CreatedAt time.Time `json:"createdAt" db:"created_at"`
}

type FollowUp struct {
	Amendments []Amendment        `json:"amendments"`
	Referrals  []OutgoingReferral `json:"referrals"`
}

func FollowUpForExam(ctx context.Context, examID uuid.UUID) (FollowUp, error) {
	amendments, err := db.Table("optometry_exam_amendments as amendment").Join("users", "users.id", "=", "amendment.signed_by").
		WhereEq("amendment.exam_id", examID).Select("amendment.*").SelectRaw("users.name AS signer").
		OrderByDesc("amendment.id").Get[Amendment](ctx)
	if err != nil {
		return FollowUp{}, err
	}
	referrals, err := db.Table("outgoing_referrals as referral").
		WhereEq("referral.exam_id", examID).Select("referral.*").SelectRaw("referral.issuer_name AS signer").
		OrderByDesc("referral.id").Get[OutgoingReferral](ctx)
	return FollowUp{Amendments: amendments, Referrals: referrals}, err
}

func RegisterFollowUp(router *routing.Router) {
	clinical := users.StaffRoutes(router).Middleware(users.Require(EditExam))
	clinical.Post("/visits/{visit}/exam/amendments", storeAmendment).Name("visits.exam.amendments.store")
	clinical.Post("/visits/{visit}/outgoing-referrals", storeOutgoingReferral).Name("visits.outgoing-referrals.store")
	clinical.Get("/visits/{visit}/outgoing-referrals/{referral}/letter", outgoingReferralLetter).Name("visits.outgoing-referrals.letter")
	clinical.Get("/visits/{visit}/outgoing-referrals/{referral}/print", printOutgoingReferral).Name("visits.outgoing-referrals.print")
}

type amendmentInput struct {
	Section    string `json:"section"`
	Correction string `json:"correction"`
	Reason     string `json:"reason"`
}

func (input *amendmentInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Section, rule.Required, rule.In("history", "findings", "assessment", "plan", "other")),
		rule.Field(&input.Correction, rule.Required, rule.Max(5000)), rule.Field(&input.Reason, rule.Required, rule.Max(1000)))
}

func storeAmendment(request *web.Request) *web.Response {
	input, err := request.Validate[amendmentInput]()
	if err != nil {
		return web.Fail(err)
	}
	input.Correction, input.Reason = strings.TrimSpace(input.Correction), strings.TrimSpace(input.Reason)
	if input.Correction == "" || input.Reason == "" {
		return web.Invalid("correction", "Enter the corrected information and a reason for the amendment.")
	}
	return storeFollowUp(request, "optometry_exam_amendments", db.Values{
		"section": input.Section, "correction": input.Correction, "reason": input.Reason,
		"signed_by": users.CurrentUser(request).ID,
	}, "Exam amendment signed. The original exam was not changed.")
}

type outgoingReferralInput struct {
	Recipient string `json:"recipient"`
	Urgency   string `json:"urgency"`
	Reason    string `json:"reason"`
}

func (input *outgoingReferralInput) Rules() validation.Rules {
	return validation.For(input, rule.Field(&input.Recipient, rule.Required, rule.Max(200)),
		rule.Field(&input.Urgency, rule.Required, rule.In("routine", "urgent")), rule.Field(&input.Reason, rule.Required, rule.Max(5000)))
}

func storeOutgoingReferral(request *web.Request) *web.Response {
	input, err := request.Validate[outgoingReferralInput]()
	if err != nil {
		return web.Fail(err)
	}
	input.Recipient, input.Reason = strings.TrimSpace(input.Recipient), strings.TrimSpace(input.Reason)
	if input.Recipient == "" || input.Reason == "" {
		return web.Invalid("recipient", "Enter the intended recipient and the clinical reason for referral.")
	}
	return storeFollowUp(request, "outgoing_referrals", db.Values{
		"recipient": input.Recipient, "urgency": input.Urgency, "reason": input.Reason,
		"issued_by": users.CurrentUser(request).ID, "issuer_name": users.CurrentUser(request).Name,
	}, "Referral issued in the clinic record. It has not been sent externally.")
}

func storeFollowUp(request *web.Request, table string, values db.Values, notice string) *web.Response {
	visitID, err := clinic.PathID(request, "visit")
	if err != nil {
		return web.Fail(err)
	}
	err = db.TransactionWithAttempts(request, 3, func(ctx context.Context) error {
		source, err := db.Table("optometry_exams").Join("visits", "visits.id", "=", "optometry_exams.visit_id").
			Join("patients", "patients.id", "=", "visits.patient_id").WhereEq("visit_id", visitID).WhereNotNull("finalized_at").
			Select("optometry_exams.id", "patients.birth_date").SelectRaw("patients.first_name || ' ' || patients.last_name AS patient_name").
			First[struct {
			ID          uuid.UUID
			PatientName string `db:"patient_name"`
			BirthDate   string `db:"birth_date"`
		}](ctx)
		if err != nil {
			return err
		}
		values["id"], values["exam_id"], values["created_at"] = uuid.NewV7(), source.ID, time.Now().UTC()
		if table == "outgoing_referrals" {
			values["number"] = clinic.NextNumber(table)
			values["patient_name"], values["patient_birth_date"] = source.PatientName, source.BirthDate
		}
		return db.Table(table).Insert(ctx, values)
	})
	if errors.Is(err, sql.ErrNoRows) {
		return web.Abort(409)
	}
	if err != nil {
		return web.Fail(err)
	}
	inertia.Flash(request, "notice", notice)
	return web.RedirectRoute("visits.show", visitID)
}

type referralLetter struct {
	OutgoingReferral
	VisitID     uuid.UUID `db:"visit_id"`
	PatientName string    `db:"patient_name"`
	BirthDate   string    `db:"patient_birth_date"`
}

func referralLetterForRequest(request *web.Request) (referralLetter, *web.Response) {
	visitID, err := clinic.PathID(request, "visit")
	if err != nil {
		return referralLetter{}, web.Fail(err)
	}
	referralID, err := clinic.PathID(request, "referral")
	if err != nil {
		return referralLetter{}, web.Fail(err)
	}
	record, err := db.Table("outgoing_referrals").Join("optometry_exams", "optometry_exams.id", "=", "outgoing_referrals.exam_id").
		WhereEq("optometry_exams.visit_id", visitID).WhereEq("outgoing_referrals.id", referralID).
		Select("outgoing_referrals.*", "optometry_exams.visit_id").SelectRaw("issuer_name AS signer").First[referralLetter](request)
	if errors.Is(err, sql.ErrNoRows) {
		return referralLetter{}, web.Abort(404)
	}
	if err != nil {
		return referralLetter{}, web.Fail(err)
	}
	return record, nil
}

func printOutgoingReferral(request *web.Request) *web.Response {
	record, failure := referralLetterForRequest(request)
	if failure != nil {
		return failure
	}
	return inertia.Render("ui/clinical-document", inertia.Props{
		"kind": "referral", "recordNumber": record.Number, "visitId": record.VisitID, "issuedAt": record.CreatedAt,
		"issuer": record.Signer, "patientName": record.PatientName, "birthDate": record.BirthDate,
		"recipient": record.Recipient, "urgency": record.Urgency, "reason": record.Reason,
	})
}

func outgoingReferralLetter(request *web.Request) *web.Response {
	record, failure := referralLetterForRequest(request)
	if failure != nil {
		return failure
	}
	letter := fmt.Sprintf("Clinical referral #%d\nIssued: %s\nTo: %s\nUrgency: %s\n\nPatient: %s\nDate of birth: %s\n\n%s\n\nIssued by: %s\n",
		record.Number, record.CreatedAt.Local().Format(time.RFC3339), record.Recipient, record.Urgency,
		record.PatientName, record.BirthDate, record.Reason, record.Signer)
	return web.Attachment(fmt.Sprintf("referral-%d.txt", record.Number), strings.NewReader(letter)).
		WithHeader("Cache-Control", "no-store").WithHeader("X-Content-Type-Options", "nosniff")
}
