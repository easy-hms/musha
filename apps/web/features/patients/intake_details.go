package patients

import (
	"context"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/features/users"
)

type CoverageInput struct {
	Provider     *string `json:"insuranceProvider"`
	Plan         *string `json:"insurancePlan"`
	MemberID     *string `json:"insuranceMemberId"`
	Relationship *string `json:"insuranceRelationship"`
	Policyholder *string `json:"insurancePolicyholder"`
}

func (input *CoverageInput) Rules() validation.Rules { return validation.For(input, input.fields()...) }

func (input *CoverageInput) fields() []validation.FieldRules {
	return []validation.FieldRules{
		rule.Field(&input.Provider, rule.Max(120)),
		rule.Field(&input.Plan, rule.Max(120)),
		rule.Field(&input.MemberID, rule.Max(80)),
		rule.Field(&input.Relationship, rule.In("self", "partner", "parent", "other")),
		rule.Field(&input.Policyholder, rule.Max(120)),
	}
}

func (input CoverageInput) hasData() bool {
	return input.Provider != nil || input.Plan != nil || input.MemberID != nil || input.Relationship != nil || input.Policyholder != nil
}

func (input CoverageInput) validate(required bool) validation.Errors {
	var invalid validation.Errors
	if !required && !input.hasData() {
		return nil
	}
	if input.Provider == nil {
		invalid.Add("insuranceProvider", "Enter the insurance provider.")
	}
	if input.MemberID == nil {
		invalid.Add("insuranceMemberId", "Enter the member ID.")
	}
	if input.Relationship == nil {
		invalid.Add("insuranceRelationship", "Select the policyholder’s relationship to the patient.")
	} else if *input.Relationship != "self" && input.Policyholder == nil {
		invalid.Add("insurancePolicyholder", "Enter the policyholder’s name.")
	}
	return invalid
}

func (input CoverageInput) insert(ctx context.Context, patientID, actorID uuid.UUID) error {
	return db.Table("patient_coverages").Insert(ctx, input.values(patientID, actorID))
}

func (input CoverageInput) values(patientID, actorID uuid.UUID) db.Values {
	if *input.Relationship == "self" {
		input.Policyholder = nil
	}
	return db.Values{
		"id": uuid.NewV7(), "patient_id": patientID, "provider": input.Provider, "plan": input.Plan, "member_id": input.MemberID,
		"relationship": input.Relationship, "policyholder": input.Policyholder,
		"recorded_by": actorID, "created_at": time.Now().UTC(),
	}
}

type ReferralInput struct {
	Source   *string `json:"referralSource"`
	Referrer *string `json:"referralReferrer"`
	Date     *string `json:"referralDate"`
	Reason   *string `json:"referralReason"`
}

func (input *ReferralInput) Rules() validation.Rules { return validation.For(input, input.fields()...) }

func (input *ReferralInput) fields() []validation.FieldRules {
	return []validation.FieldRules{
		rule.Field(&input.Source, rule.In("clinician", "self", "other")),
		rule.Field(&input.Referrer, rule.Max(140)),
		rule.Field(&input.Date, rule.Max(10)),
		rule.Field(&input.Reason, rule.Max(1000)),
	}
}

func (input ReferralInput) hasData() bool {
	return input.Source != nil || input.Referrer != nil || input.Date != nil || input.Reason != nil
}

func (input ReferralInput) validate(ctx context.Context, required bool) validation.Errors {
	var invalid validation.Errors
	if !required && !input.hasData() {
		return nil
	}
	if input.Source == nil {
		invalid.Add("referralSource", "Select a referral source.")
	} else if *input.Source == "clinician" && input.Referrer == nil {
		invalid.Add("referralReferrer", "Enter the referring clinician or practice.")
	}
	if input.Date != nil {
		date, err := time.Parse(time.DateOnly, *input.Date)
		if err != nil || date.Year() < 1 || *input.Date > ClinicNow(ctx).Format(time.DateOnly) {
			invalid.Add("referralDate", "Enter a valid referral date that is not in the future.")
		}
	}
	return invalid
}

func (input ReferralInput) insert(ctx context.Context, patientID, actorID uuid.UUID, visitID *uuid.UUID) error {
	return db.Table("patient_referrals").Insert(ctx, input.values(patientID, actorID, visitID))
}

func (input ReferralInput) values(patientID, actorID uuid.UUID, visitID *uuid.UUID) db.Values {
	return db.Values{
		"id": uuid.NewV7(), "patient_id": patientID, "visit_id": visitID, "source": input.Source, "referrer": input.Referrer,
		"referral_date": input.Date, "reason": input.Reason, "recorded_by": actorID, "created_at": time.Now().UTC(),
	}
}

type coverageRecord struct {
	ID               uuid.UUID  `json:"id"`
	Provider         string     `json:"provider"`
	Plan             *string    `json:"plan"`
	MemberID         string     `json:"memberId" db:"member_id"`
	Relationship     string     `json:"relationship"`
	Policyholder     *string    `json:"policyholder"`
	Status           string     `json:"status"`
	Superseded       bool       `json:"superseded"`
	SupersedesID     *uuid.UUID `json:"supersedesId" db:"supersedes_id"`
	CorrectionReason *string    `json:"correctionReason" db:"correction_reason"`
}

type referralRecord struct {
	ID               uuid.UUID  `json:"id"`
	Source           string     `json:"source"`
	Referrer         *string    `json:"referrer"`
	Date             *string    `json:"date" db:"referral_date"`
	Reason           *string    `json:"reason,omitempty"`
	VisitID          *uuid.UUID `json:"visitId" db:"visit_id"`
	VisitNumber      *int64     `json:"visitNumber" db:"visit_number"`
	Superseded       bool       `json:"superseded"`
	SupersedesID     *uuid.UUID `json:"supersedesId" db:"supersedes_id"`
	CorrectionReason *string    `json:"correctionReason,omitempty" db:"correction_reason"`
}

func addCoverage(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	input, err := request.Validate[CoverageInput]()
	if err != nil {
		return web.Fail(err)
	}
	if invalid := input.validate(true); len(invalid) > 0 {
		return web.InvalidErrors(invalid)
	}
	actor := users.CurrentUser(request).ID
	if err := activePatientWrite(request, patient.ID, func(ctx context.Context) error {
		return input.insert(ctx, patient.ID, actor)
	}); err != nil {
		return patientWriteFailure(err)
	}
	inertia.Flash(request, "notice", "Insurance coverage recorded.")
	return web.RedirectRoute("patients.show", patient.ID)
}

func addReferral(request *web.Request) *web.Response {
	patient, err := model.FromRoute[Patient](request)
	if err != nil {
		return web.Fail(err)
	}
	input, err := request.Validate[ReferralInput]()
	if err != nil {
		return web.Fail(err)
	}
	if invalid := input.validate(request, true); len(invalid) > 0 {
		return web.InvalidErrors(invalid)
	}
	actor := users.CurrentUser(request).ID
	if err := activePatientWrite(request, patient.ID, func(ctx context.Context) error {
		return input.insert(ctx, patient.ID, actor, nil)
	}); err != nil {
		return patientWriteFailure(err)
	}
	inertia.Flash(request, "notice", "Referral recorded.")
	return web.RedirectRoute("patients.show", patient.ID)
}
