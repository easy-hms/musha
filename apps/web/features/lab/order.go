package lab

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"go.laravel.com/db"
)

type optics struct {
	Eye      string `json:"eye"`
	Sphere   *int64 `json:"sphereHundredths" db:"sphere_hundredths"`
	Cylinder *int64 `json:"cylinderHundredths" db:"cylinder_hundredths"`
	Axis     *int64 `json:"axis"`
	Add      *int64 `json:"addHundredths" db:"add_hundredths"`
}

type order struct {
	ID                  int64      `json:"id"`
	DispensingID        int64      `json:"dispensingId" db:"dispensing_order_id"`
	PrescriptionID      int64      `json:"prescriptionId" db:"prescription_id"`
	Frame               string     `json:"frame" db:"frame_label"`
	Lens                string     `json:"lens" db:"lens_label"`
	Currency            string     `json:"currency"`
	FramePrice          int64      `json:"frameMinor" db:"frame_minor"`
	LensPrice           int64      `json:"lensMinor" db:"lens_minor"`
	SubmittedAt         time.Time  `json:"submittedAt" db:"submitted_at"`
	SubmittedBy         string     `json:"submittedBy" db:"submitter"`
	Fitting             string     `json:"-"`
	HandedOverAt        *time.Time `json:"handedOverAt" db:"handed_over_at"`
	HandoverMethod      *string    `json:"handoverMethod" db:"handover_method"`
	FulfillmentStatus   string     `json:"fulfillmentStatus"`
	FulfillmentRevision int        `json:"fulfillmentRevision"`
}

type candidate struct {
	ID             int64      `json:"id"`
	Frame          string     `json:"frame" db:"frame_label"`
	Lens           string     `json:"lens" db:"lens_label"`
	ConfirmedAt    *time.Time `json:"confirmedAt" db:"confirmed_at"`
	Balance        int64      `json:"balanceMinor"`
	Currency       string     `json:"currency"`
	PrescriptionID int64      `json:"prescriptionId" db:"prescription_id"`
	Fitting        string     `json:"-"`
}

var errNotReady = errors.New("Confirm the dispensing order and pay the full visit invoice before submitting to the lab queue.")
var errCancelled = errors.New("A cancelled lab order cannot be resubmitted.")

func submit(ctx context.Context, visitID, actorID, expectedID int64) (bool, error) {
	var created bool
	err := db.Transaction(ctx, func(ctx context.Context) error {
		source := bindDispensing(eligible(visitID), expectedID).
			WhereNotExists(db.Table("lab_orders").WhereColumn("lab_orders.dispensing_order_id", "=", "dispensing_orders.id")).
			Select("dispensing_orders.id", "dispensing_orders.prescription_id", "dispensing_orders.frame_label", "dispensing_orders.lens_label", "dispensing_orders.currency", "dispensing_orders.frame_minor", "dispensing_orders.lens_minor", "dispensing_orders.fitting").
			SelectRaw("?, ?", actorID, time.Now().UTC())
		count, err := db.Table("lab_orders").InsertUsing(ctx, []string{
			"dispensing_order_id", "prescription_id", "frame_label", "lens_label", "currency", "frame_minor", "lens_minor", "fitting", "submitted_by", "submitted_at",
		}, source)
		if err != nil {
			return err
		}
		saved, err := bindDispensing(workspaceOrder(visitID), expectedID).
			Select("lab_orders.id", "lab_orders.prescription_id", "lab_orders.fulfillment_status").First[order](ctx)
		if errors.Is(err, sql.ErrNoRows) && count == 0 {
			return errNotReady
		}
		if err == nil && saved.FulfillmentStatus == "cancelled" {
			return errCancelled
		}
		if err != nil || count == 0 {
			return err
		}
		eyes := db.Table("prescription_eyes").WhereEq("prescription_id", saved.PrescriptionID).
			SelectRaw("? AS lab_order_id", saved.ID).SelectRaw("eye, sphere_hundredths, cylinder_hundredths, axis, add_hundredths")
		copied, err := db.Table("lab_order_eyes").InsertUsing(ctx,
			[]string{"lab_order_id", "eye", "sphere_hundredths", "cylinder_hundredths", "axis", "add_hundredths"}, eyes)
		if err != nil {
			return err
		}
		if copied == 0 {
			return errNotReady
		}
		created = true
		return nil
	})
	return created, err
}

func candidateForVisit(visitID int64) *db.Query {
	return db.Table("dispensing_orders").Join("visit_invoices", "visit_invoices.id", "=", "dispensing_orders.invoice_id").
		WhereEq("dispensing_orders.visit_id", visitID).WhereColumn("visit_invoices.visit_id", "=", "dispensing_orders.visit_id").
		WhereNull("dispensing_orders.cancelled_at").WhereNull("visit_invoices.voided_at").
		WhereColumn("visit_invoices.currency", "=", "dispensing_orders.currency")
}

func eligible(visitID int64) *db.Query {
	return candidateForVisit(visitID).
		Join("prescriptions", "prescriptions.id", "=", "dispensing_orders.prescription_id").
		Join("optometry_exams", "optometry_exams.id", "=", "prescriptions.exam_id").
		WhereColumn("optometry_exams.visit_id", "=", "dispensing_orders.visit_id").
		WhereNotNull("dispensing_orders.confirmed_at").WhereNotNull("prescriptions.issued_at").
		WhereColumn("visit_invoices.total_minor", "=", "visit_invoices.paid_minor").
		WhereExists(db.Table("prescription_eyes").WhereColumn("prescription_eyes.prescription_id", "=", "prescriptions.id")).
		WhereExists(db.Table("visit_invoice_lines").WhereColumn("invoice_id", "=", "visit_invoices.id").
			WhereColumn("dispensing_order_id", "=", "dispensing_orders.id").WhereEq("kind", "dispensing"))
}

func ordersForVisit(visitID int64) *db.Query {
	return db.Table("lab_orders").Join("dispensing_orders", "dispensing_orders.id", "=", "lab_orders.dispensing_order_id").
		WhereEq("dispensing_orders.visit_id", visitID)
}

func workspaceOrder(visitID int64) *db.Query {
	return ordersForVisit(visitID).WhereRaw("dispensing_orders.id = (SELECT id FROM dispensing_orders WHERE visit_id = ? ORDER BY id DESC LIMIT 1)", visitID)
}

func bindDispensing(query *db.Query, expectedID int64) *db.Query {
	if expectedID == 0 {
		return query.WhereNull("dispensing_orders.replaces_id")
	}
	return query.WhereEq("dispensing_orders.id", expectedID)
}
