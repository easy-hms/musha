package visits_test

import (
	"fmt"
	"testing"
	"time"

	"go.laravel.com/db"

	"app/features/users"
	"app/features/visits"
	"app/tests"
)

func TestLabSubmissionRequiresAConfirmedPaidOrderAndSnapshotsItOnce(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	operator := client.Create(users.Factory)
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	staff := client.ActingAs(&operator)
	patientID := insertExamFixture(t, ctx, "patients", db.Values{"first_name": "Synthetic", "last_name": "Patient", "birth_date": "2000-01-01"})
	visitID := insertExamFixture(t, ctx, "visits", db.Values{"patient_id": patientID, "stage": visits.ConsultationCompleted})
	examID := insertExamFixture(t, ctx, "optometry_exams", db.Values{"visit_id": visitID, "finalized_at": time.Now().UTC(), "assessment": "Private clinical note"})
	rxID := insertExamFixture(t, ctx, "prescriptions", db.Values{
		"exam_id": examID, "recorded_by": clinician.ID, "issued_by": clinician.ID, "issued_at": time.Now().UTC(), "instructions": "Private instructions",
	})
	insertExamFixture(t, ctx, "prescription_eyes", db.Values{"prescription_id": rxID, "eye": "right", "sphere_hundredths": 0, "cylinder_hundredths": -75, "axis": 180})
	frameID := insertExamFixture(t, ctx, "dispensing_frames", db.Values{"code": "FRAME", "name": "Demo frame", "currency": "EUR", "price_minor": 4500, "on_hand": 1})
	lensID := insertExamFixture(t, ctx, "dispensing_lens_packages", db.Values{"code": "LENS", "name": "Demo coated lens", "currency": "EUR", "price_minor": 6000})
	root := fmt.Sprintf("/visits/%s", visitID)
	invoice, dispensing, lab := root+"/invoice", root+"/dispensing", root+"/lab"

	client.Get("/lab").AssertRedirect("/login")
	client.PostJSON(lab, nil).AssertUnauthorized()
	staff.Get(lab).AssertOK().AssertProp("canSubmit", false).AssertProp("candidate", nil)
	staff.PostJSON(lab, nil).AssertUnprocessable().AssertInvalid("submission")
	client.PostJSON(lab+"/handover", nil).AssertUnauthorized()
	staff.PostJSON(lab+"/handover", map[string]string{"method": "collected"}).AssertUnprocessable().AssertInvalid("method")
	staff.Get(lab).AssertProp("progress", "consultation_done")
	staff.PostJSON(invoice, map[string]string{"amount": "80.25", "currency": "EUR"}).AssertRedirect(invoice)
	pay := func(amount, key string) {
		staff.PostJSON(invoice+"/payments", map[string]string{"amount": amount, "submissionKey": key}).AssertRedirect(invoice)
	}
	pay("80.25", "AAAAAAAAAAAAAAAAAAAAAAAAAA")
	fitting := map[string]any{
		"right": map[string]string{"pd": "32.25", "segmentHeight": "19.5", "opticalCentre": "0", "prism": "1.50"},
		"left":  map[string]string{"pd": "31.50"}, "tint": "Brown 20%", "coating": " Anti-reflective ",
	}
	quote := map[string]any{"version": 0, "frameId": frameID, "lensId": lensID, "fitting": fitting}
	staff.PostJSON(dispensing, quote).AssertUnprocessable().AssertInvalid("fitting.right.prismBase")
	fitting["right"].(map[string]string)["prismBase"] = "in"
	fitting["left"].(map[string]string)["pd"] = "31.123"
	staff.PostJSON(dispensing, quote).AssertUnprocessable().AssertInvalid("fitting.left.pd")
	fitting["left"].(map[string]string)["pd"] = "31.50"
	staff.PostJSON(dispensing, quote).AssertRedirect(dispensing)
	staff.Get(root+"/dispensing-billing").AssertOK().AssertProp("fitting.right.opticalCentre", "0").AssertProp("fitting.coating", "Anti-reflective").AssertProp("progress", "dispensing")
	staff.Get(lab).AssertOK().AssertProp("canSubmit", false).AssertProp("candidate.balanceMinor", 0)
	staff.PostJSON(lab, nil).AssertUnprocessable().AssertInvalid("submission")
	staff.PostJSON(dispensing+"/confirm", map[string]int{"version": 1}).AssertRedirect(dispensing)
	pay("100.00", "BBBBBBBBBBBBBBBBBBBBBBBBBB")
	staff.Get(lab).AssertOK().AssertProp("canSubmit", false).AssertProp("candidate.balanceMinor", 500).AssertProp("progress", "payment_due")
	staff.PostJSON(lab, nil).AssertUnprocessable().AssertInvalid("submission")
	client.AssertDatabaseEmpty("lab_orders")
	pay("5.00", "CCCCCCCCCCCCCCCCCCCCCCCCCC")
	staff.Get(lab).AssertOK().AssertProp("canSubmit", true).AssertProp("candidate.prescriptionId", rxID).
		AssertProp("eyes.0.sphereHundredths", 0).AssertProp("fitting.right.pd", "32.25").AssertProp("progress", "lab").
		AssertPropMissing("exam").AssertPropMissing("instructions")

	if _, err := db.Exec(ctx, `CREATE TRIGGER reject_lab_eye BEFORE INSERT ON lab_order_eyes BEGIN SELECT RAISE(ABORT, 'lab optics unavailable'); END`); err != nil {
		t.Fatal(err)
	}
	staff.PostJSON(lab, nil).AssertStatus(500)
	client.AssertDatabaseEmpty("lab_orders")
	if _, err := db.Exec(ctx, "DROP TRIGGER reject_lab_eye"); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		staff.PostJSON(lab, nil).AssertRedirect(lab)
	}
	client.ActingAs(&clinician).PostJSON(root+"/prescription", map[string]any{
		"intent": "replace", "version": 1, "supersedesId": rxID, "revisionReason": "Updated refraction", "right": map[string]string{"sphere": "-0.50"},
	}).AssertRedirect(root + "/prescription")
	client.ActingAs(&clinician).Get(fmt.Sprintf("%s/prescription/%s/print", root, rxID)).AssertOK().AssertProp("superseded", true)
	staff.Get(root+"/dispensing-billing").AssertOK().AssertProp("prescription.id", rxID).AssertProp("prescription.eyes.0.sphereHundredths", 0)
	staff.PostJSON(dispensing+"/cancellation", map[string]any{"version": 2, "reason": "Test cancellation after lab"}).AssertUnprocessable().AssertInvalid("cancellation")
	admin := client.Create(users.Factory, func(user *users.User) { user.Role = users.Admin })
	client.ActingAs(&admin).PostJSON(invoice+"/events", map[string]string{
		"kind": "refund", "amount": "5.00", "reason": "Test refund after lab", "submissionKey": "AAAAAAAAAAAAAAAAAAAAAAAAAA",
	}).AssertUnprocessable().AssertInvalid("invoiceEvent")
	client.AssertDatabaseEmpty("visit_invoice_events")
	client.AssertDatabaseCount("lab_orders", 1)
	client.AssertDatabaseCount("lab_order_eyes", 1)
	client.AssertDatabaseHas("lab_orders", db.Values{"prescription_id": rxID, "submitted_by": operator.ID, "frame_minor": 4500, "lens_minor": 6000})
	client.AssertDatabaseHas("lab_order_eyes", db.Values{"eye": "right", "sphere_hundredths": 0, "cylinder_hundredths": -75, "axis": 180})
	client.AssertDatabaseHas("dispensing_frames", db.Values{"id": frameID, "reserved": 1})
	client.AssertDatabaseHas("visit_invoices", db.Values{"visit_id": visitID, "paid_minor": 18525, "total_minor": 18525})
	if _, err := db.Table("dispensing_frames").WhereEq("id", frameID).Update(ctx, db.Values{"name": "Renamed frame"}); err != nil {
		t.Fatal(err)
	}
	staff.Get(lab).AssertOK().AssertProp("canSubmit", false).AssertProp("order.frame", "FRAME · Demo frame").
		AssertProp("order.submittedBy", operator.Name).AssertProp("eyes.0.axis", 180).AssertProp("canHandover", false).
		AssertProp("progress", "lab_fulfillment").AssertProp("fitting.right.prismBase", "in").AssertProp("fitting.tint", "Brown 20%")
	staff.Get("/lab?page=99&size=0").AssertOK().AssertInertia("features/lab/queue/page").
		AssertProp("paging.page", 1).AssertProp("rowCount", 1).AssertProp("rows.0.visitId", visitID).
		AssertProp("summary.total", 1).AssertPropMissing("rows.0.patient")
	day := time.Now().Format(time.DateOnly)
	query := map[string]any{"page": 1, "size": 10, "sort": "submittedAt", "desc": true, "from": day, "to": day,
		"visitNumber": fmt.Sprint(tests.Number(t, client.Context(), "visits", visitID)), "frame": "DEMO frame", "lens": "coated lens"}
	client.PostJSON("/lab/query", query).AssertUnauthorized()
	staff.PostJSON("/lab/query", query).AssertOK().AssertJSONPath("rowCount", 1).
		AssertJSONPath("rows.0.visitId", visitID).AssertJSONMissingPath("rows.0.patient").AssertJSONMissingPath("rows.0.prescription")
	query["frame"] = "Renamed frame"
	staff.PostJSON("/lab/query", query).AssertOK().AssertJSONPath("rowCount", 0).AssertJSONCount("rows", 0)
	query["number"] = "0"
	staff.PostJSON("/lab/query", query).AssertUnprocessable().AssertInvalid("number")
	delete(query, "number")
	query["from"], query["to"] = "2028-01-02", "2028-01-01"
	staff.PostJSON("/lab/query", query).AssertUnprocessable().AssertInvalid("to")
	handover := lab + "/handover"
	fulfillment := lab + "/fulfillment"
	client.PostJSON(fulfillment, nil).AssertUnauthorized()
	staff.PostJSON(fulfillment, map[string]any{"action": "cancel_lab", "revision": 0, "note": "Not sent"}).AssertForbidden()
	staff.PostJSON(handover, map[string]string{"method": "collected"}).AssertUnprocessable().AssertInvalid("method")
	staff.PostJSON(fulfillment, map[string]any{"action": "pass_qc", "revision": 0}).AssertUnprocessable().AssertInvalid("action")
	staff.Get("/dashboard").AssertOK().AssertProp("actionable", 1)
	staff.PostJSON(fulfillment, map[string]any{"action": "send", "revision": 0}).AssertRedirect(lab)
	staff.Get("/dashboard").AssertOK().AssertProp("actionable", 0)
	staff.PostJSON(fulfillment, map[string]any{"action": "receive", "revision": 0}).AssertUnprocessable().AssertInvalid("action")
	staff.PostJSON(fulfillment, map[string]any{"action": "receive", "revision": 1}).AssertRedirect(lab)
	staff.PostJSON(fulfillment, map[string]any{"action": "fail_qc", "revision": 2, "note": "  "}).AssertUnprocessable().AssertInvalid("note")
	staff.PostJSON(fulfillment, map[string]any{"action": "fail_qc", "revision": 2, "note": "Lens scratched"}).AssertRedirect(lab)
	staff.Get(lab).AssertOK().AssertProp("order.fulfillmentStatus", "remake").AssertProp("canHandover", false)
	staff.Get("/dashboard").AssertOK().AssertProp("labCount", 1).AssertProp("labRows.0.visitId", visitID).
		AssertProp("labRows.0.status", "remake").AssertProp("actionable", 1).AssertProp("unpaid", 0).AssertProp("lowStock", nil)
	staff.PostJSON(fulfillment, map[string]any{"action": "send_remake", "revision": 3}).AssertRedirect(lab)
	staff.Get("/dashboard").AssertOK().AssertProp("labCount", 0)
	staff.PostJSON(fulfillment, map[string]any{"action": "receive", "revision": 4}).AssertRedirect(lab)
	staff.PostJSON(fulfillment, map[string]any{"action": "pass_qc", "revision": 5}).AssertRedirect(lab)
	staff.PostJSON(fulfillment, map[string]any{"action": "notify", "revision": 6, "note": "Called patient"}).AssertRedirect(lab)
	client.AssertDatabaseCount("lab_order_events", 7)
	staff.Get(lab).AssertOK().AssertProp("progress", "handover").AssertProp("canHandover", true).
		AssertProp("fulfillmentEvents.0.recorder", operator.Name).AssertProp("fulfillmentEvents.0.note", "Called patient")
	staff.PostJSON(handover, map[string]string{"method": "delivered"}).AssertUnprocessable().AssertInvalid("method")
	staff.PostJSON(fulfillment, map[string]any{"action": "dispatch", "revision": 7, "note": "Courier reference: SYNTHETIC-42"}).AssertRedirect(lab)
	staff.Get(lab).AssertOK().AssertProp("order.fulfillmentStatus", "in_transit").AssertProp("canHandover", true)
	staff.PostJSON(handover, map[string]string{"method": "collected"}).AssertUnprocessable().AssertInvalid("method")
	staff.PostJSON(handover, map[string]string{"method": "shipped"}).AssertUnprocessable().AssertInvalid("method")
	if _, err := db.Exec(ctx, `CREATE TRIGGER reject_stock_consumption BEFORE UPDATE OF on_hand ON dispensing_frames BEGIN SELECT RAISE(ABORT, 'stock write unavailable'); END`); err != nil {
		t.Fatal(err)
	}
	staff.PostJSON(handover, map[string]string{"method": "delivered"}).AssertStatus(500)
	staff.Get(lab).AssertOK().AssertProp("progress", "handover").AssertProp("order.handedOverAt", nil)
	if _, err := db.Exec(ctx, "DROP TRIGGER reject_stock_consumption"); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		staff.PostJSON(handover, map[string]string{"method": "delivered"}).AssertRedirect(lab)
	}
	staff.PostJSON(handover, map[string]string{"method": "collected"}).AssertUnprocessable().AssertInvalid("method")
	client.AssertDatabaseHas("lab_orders", db.Values{"prescription_id": rxID, "handover_method": "delivered", "handed_over_by": operator.ID})
	client.AssertDatabaseHas("dispensing_frames", db.Values{"id": frameID, "on_hand": 0, "reserved": 0})
	client.AssertDatabaseHas("frame_stock_movements", db.Values{"frame_id": frameID, "kind": "handover", "on_hand_delta": -1, "reserved_delta": -1, "on_hand_after": 0, "reserved_after": 0})
	staff.Get(lab).AssertOK().AssertProp("canHandover", false).AssertProp("progress", "complete").AssertProp("order.handoverMethod", "delivered")
	staff.Get(root+"/dispensing-billing").AssertOK().AssertProp("progress", "complete")
	staff.Get("/visits").AssertOK().AssertProp("queue.rows.0.progress", "complete")
	staff.PostJSON("/visits/query", map[string]any{"page": 1, "size": 10, "sort": "number", "stage": "complete"}).
		AssertOK().AssertJSONPath("rowCount", 1).AssertJSONPath("rows.0.progress", "complete")
}
