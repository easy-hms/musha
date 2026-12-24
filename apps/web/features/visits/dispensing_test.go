package visits_test

import (
	"fmt"
	"testing"
	"time"
	"uuid"

	"go.laravel.com/db"

	"app/features/users"
	"app/features/visits"
	"app/tests"
)

func TestDispensingConfirmationReservesTheLastFrameAndChargesExactlyOnce(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	staffUser := client.Create(users.Factory)
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	staff := client.ActingAs(&staffUser)
	frameID := insertExamFixture(t, ctx, "dispensing_frames", db.Values{
		"code": "FR-01", "name": "Demo frame", "currency": "EUR", "price_minor": 4500, "on_hand": 1,
	})
	lensID := insertExamFixture(t, ctx, "dispensing_lens_packages", db.Values{
		"code": "LN-01", "name": "Demo lens package", "currency": "EUR", "price_minor": 6000,
	})
	wrongCurrency := insertExamFixture(t, ctx, "dispensing_lens_packages", db.Values{
		"code": "LN-02", "name": "Wrong currency package", "currency": "USD", "price_minor": 6000,
	})
	makeVisit := func() (uuid.UUID, uuid.UUID, string) {
		patientID := insertExamFixture(t, ctx, "patients", db.Values{"first_name": "Demo", "last_name": "Patient", "birth_date": "1970-01-01"})
		visitID := insertExamFixture(t, ctx, "visits", db.Values{"stage": visits.ConsultationCompleted, "patient_id": patientID})
		examID := insertExamFixture(t, ctx, "optometry_exams", db.Values{"visit_id": visitID, "finalized_at": time.Now().UTC()})
		return visitID, examID, fmt.Sprintf("/visits/%s/dispensing", visitID)
	}
	issued := func(examID uuid.UUID) uuid.UUID {
		identifier := insertExamFixture(t, ctx, "prescriptions", db.Values{
			"exam_id": examID, "issued_at": time.Now().UTC(), "issued_by": clinician.ID, "recorded_by": clinician.ID, "instructions": "Not part of the dispensing payload",
		})
		insertExamFixture(t, ctx, "prescription_eyes", db.Values{"prescription_id": identifier, "eye": "right", "sphere_hundredths": -25})
		return identifier
	}
	firstVisit, firstExam, firstPath := makeVisit()
	workspace := fmt.Sprintf("/visits/%s/dispensing-billing", firstVisit)
	invoiceWorkspace := workspace + "?section=invoice"
	secondVisit, secondExam, secondPath := makeVisit()
	client.Get(firstPath).AssertRedirect("/login")
	client.Get(workspace).AssertRedirect("/login")
	staff.Get(firstPath).AssertRedirect(workspace)
	staff.Get(workspace).AssertOK().AssertProp("account", nil).AssertProp("prescription", nil)
	draft := map[string]any{"version": 0, "frameId": frameID, "lensId": lensID}
	staff.PostJSON(firstPath, draft).AssertUnprocessable().AssertInvalid("version")
	source := issued(firstExam)
	issued(secondExam)
	for _, visit := range []uuid.UUID{firstVisit, secondVisit} {
		invoice := fmt.Sprintf("/visits/%s/invoice", visit)
		staff.PostJSON(invoice, map[string]string{"amount": "80.25", "currency": "EUR"}).AssertRedirect(invoice)
	}
	staff.Get(workspace).AssertOK().AssertProp("canConsult", false).AssertProp("prescription.id", source).
		AssertProp("prescription.eyes.0.sphereHundredths", -25).AssertPropMissing("prescription.instructions").
		AssertProp("frames.0.available", 1).AssertPropCount("lenses", 1)
	draft["lensId"] = wrongCurrency
	staff.PostJSON(firstPath, draft).AssertUnprocessable().AssertInvalid("lensId")
	draft["lensId"] = lensID
	bandID := insertExamFixture(t, ctx, "lens_price_bands", db.Values{"lens_id": lensID, "max_sphere": 24, "max_cylinder": 0, "price_minor": 7000})
	staff.PostJSON(firstPath, draft).AssertUnprocessable().AssertInvalid("lensId")
	staff.Get(workspace).AssertOK().AssertPropCount("lenses", 0)
	if _, err := db.Table("lens_price_bands").WhereEq("id", bandID).Delete(ctx); err != nil {
		t.Fatal(err)
	}
	staff.PostJSON(firstPath, draft).AssertRedirect(firstPath)
	staff.PostJSON(secondPath, draft).AssertRedirect(secondPath)
	staff.PostJSON(firstPath, draft).AssertUnprocessable().AssertInvalid("version")
	client.AssertDatabaseHas("dispensing_orders", db.Values{"visit_id": firstVisit, "prescription_id": source, "frame_minor": 4500, "lens_minor": 6000})
	client.AssertDatabaseHas("dispensing_frames", db.Values{"id": frameID, "reserved": 0})
	client.AssertDatabaseHas("visit_invoices", db.Values{"visit_id": firstVisit, "total_minor": 8025})

	if _, err := db.Exec(ctx, `CREATE TRIGGER reject_dispensing_line BEFORE INSERT ON visit_invoice_lines
		WHEN NEW.kind = 'dispensing' BEGIN SELECT RAISE(ABORT, 'line unavailable'); END`); err != nil {
		t.Fatal(err)
	}
	confirmation := map[string]int{"version": 1}
	staff.PostJSON(firstPath+"/confirm", confirmation).AssertStatus(500)
	client.AssertDatabaseHas("dispensing_orders", db.Values{"visit_id": firstVisit, "confirmed_at": nil, "version": 1})
	client.AssertDatabaseHas("dispensing_frames", db.Values{"id": frameID, "reserved": 0})
	client.AssertDatabaseHas("visit_invoices", db.Values{"visit_id": firstVisit, "total_minor": 8025})
	movements, err := db.Table("frame_stock_movements").WhereEq("frame_id", frameID).Count(ctx)
	if err != nil || movements != 0 {
		t.Fatalf("rollback left %d stock movements: %v", movements, err)
	}
	if _, err := db.Exec(ctx, "DROP TRIGGER reject_dispensing_line"); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		staff.PostJSON(firstPath+"/confirm", confirmation).AssertRedirect(firstPath)
	}
	staff.PostJSON(secondPath+"/confirm", confirmation).AssertUnprocessable().AssertInvalid("confirm")
	client.AssertDatabaseHas("dispensing_orders", db.Values{"visit_id": secondVisit, "confirmed_at": nil, "version": 1})
	client.AssertDatabaseHas("dispensing_frames", db.Values{"id": frameID, "on_hand": 1, "reserved": 1})
	client.AssertDatabaseHas("frame_stock_movements", db.Values{"frame_id": frameID, "kind": "reserve", "actor_id": staffUser.ID, "on_hand_delta": 0, "reserved_delta": 1, "reserved_after": 1})
	client.AssertDatabaseCount("visit_invoice_lines", 3)
	staff.Get(workspace).AssertOK().AssertProp("order.version", 2).AssertProp("account.totalMinor", 18525).
		AssertProp("account.paidMinor", 0)
	client.AssertDatabaseHas("visit_invoices", db.Values{"visit_id": secondVisit, "total_minor": 8025})
	staff.Get(fmt.Sprintf("/visits/%s", firstVisit)).AssertForbidden()

	invoice := fmt.Sprintf("/visits/%s/invoice", firstVisit)
	staff.Get(workspace).AssertOK().AssertInertia("features/dispensing/page").AssertProp("openInvoice", false).
		AssertProp("invoice.totalMinor", 18525).AssertPropCount("lines", 2)
	staff.Get(invoice).AssertRedirect(invoiceWorkspace)
	staff.Get(invoiceWorkspace).AssertOK().AssertInertia("features/dispensing/page").AssertProp("openInvoice", true).
		AssertProp("order.version", 2).AssertProp("invoice.totalMinor", 18525).AssertProp("canCorrectInvoice", false)
	staff.PostJSON(invoice+"/payments", map[string]string{"amount": "185.25", "submissionKey": "AAAAAAAAAAAAAAAAAAAAAAAAAA"}).AssertRedirect(invoice)
	cancellation := map[string]any{"version": 2, "reason": "Patient cancelled the order"}
	staff.PostJSON(firstPath+"/cancellation", cancellation).AssertUnprocessable().AssertInvalid("cancellation")
	client.AssertDatabaseHas("dispensing_orders", db.Values{"visit_id": firstVisit, "version": 2, "cancelled_at": nil})
	client.AssertDatabaseHas("dispensing_frames", db.Values{"id": frameID, "reserved": 1})
	client.AssertDatabaseEmpty("visit_invoice_events")
	refund := map[string]string{"kind": "refund", "amount": "105", "reason": "Cash returned", "submissionKey": "BBBBBBBBBBBBBBBBBBBBBBBBBB"}
	staff.PostJSON(invoice+"/events", refund).AssertForbidden()
	admin := client.Create(users.Factory, func(user *users.User) { user.Role = users.Admin })
	signedInAdmin := client.ActingAs(&admin)
	for range 2 {
		signedInAdmin.PostJSON(invoice+"/events", refund).AssertRedirect(invoice)
	}
	refund["amount"] = "100"
	signedInAdmin.PostJSON(invoice+"/events", refund).AssertUnprocessable().AssertInvalid("invoiceEvent")
	staff.PostJSON(firstPath+"/cancellation", cancellation).AssertRedirect(firstPath)
	staff.PostJSON(firstPath+"/cancellation", cancellation).AssertUnprocessable().AssertInvalid("cancellation")
	staff.PostJSON(firstPath+"/confirm", confirmation).AssertUnprocessable().AssertInvalid("confirm")
	client.AssertDatabaseHas("dispensing_frames", db.Values{"id": frameID, "on_hand": 1, "reserved": 0})
	client.AssertDatabaseHas("frame_stock_movements", db.Values{"frame_id": frameID, "kind": "release", "on_hand_after": 1, "reserved_delta": -1, "reserved_after": 0})
	client.AssertDatabaseHas("visit_invoices", db.Values{"visit_id": firstVisit, "total_minor": 8025, "paid_minor": 8025})
	client.AssertDatabaseCount("visit_invoice_lines", 3)
	client.AssertDatabaseCount("visit_invoice_events", 2)
	staff.Get(invoiceWorkspace).AssertOK().AssertProp("events.0.kind", "dispensing_credit").AssertPropCount("payments", 1)
	staff.Get(fmt.Sprintf("/visits/%s/lab", firstVisit)).AssertOK().AssertProp("canSubmit", false)
	staff.PostJSON(secondPath+"/confirm", confirmation).AssertRedirect(secondPath)
}
