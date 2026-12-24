package visits_test

import (
	"fmt"
	"testing"
	"uuid"

	"go.laravel.com/db"

	"app/features/users"
	"app/features/visits"
	"app/tests"
)

func TestInvoiceCorrectionsAndVoidPreserveTheOriginalAndBlockNewPayments(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	user := client.Create(users.Factory)
	staff := client.ActingAs(&user)
	clinician := client.Create(users.Factory, func(user *users.User) { user.Role = users.Clinician })
	admin := client.Create(users.Factory, func(user *users.User) { user.Role = users.Admin })
	signedInAdmin := client.ActingAs(&admin)
	patient := insertExamFixture(t, ctx, "patients", db.Values{"first_name": "Demo", "last_name": "Patient", "birth_date": "1970-01-01"})
	visit := insertExamFixture(t, ctx, "visits", db.Values{"stage": visits.ConsultationCompleted, "patient_id": patient})
	path := fmt.Sprintf("/visits/%s/invoice", visit)
	workspace := fmt.Sprintf("/visits/%s/dispensing-billing?section=invoice", visit)
	staff.PostJSON(path, map[string]string{"amount": "80", "currency": "EUR"}).AssertRedirect(path)
	credit := map[string]string{"kind": "credit", "amount": "5", "reason": "Fee correction", "submissionKey": "CCCCCCCCCCCCCCCCCCCCCCCCCC"}
	staff.Get(workspace).AssertOK().AssertProp("canCorrectInvoice", false)
	staff.PostJSON(path+"/events", credit).AssertForbidden()
	client.ActingAs(&clinician).Get(workspace).AssertOK().AssertProp("canCorrectInvoice", false)
	client.ActingAs(&clinician).PostJSON(path+"/events", credit).AssertForbidden()
	client.AssertDatabaseEmpty("visit_invoice_events")
	signedInAdmin.Get(workspace).AssertOK().AssertProp("canCorrectInvoice", true).AssertProp("canConsult", false)
	for range 2 {
		signedInAdmin.PostJSON(path+"/events", credit).AssertRedirect(path)
	}
	debit := map[string]string{"kind": "debit", "amount": "2", "reason": "Missed surcharge", "submissionKey": "DDDDDDDDDDDDDDDDDDDDDDDDDD"}
	signedInAdmin.PostJSON(path+"/events", debit).AssertRedirect(path)
	staff.Get(workspace).AssertOK().AssertProp("invoice.totalMinor", 7700).AssertProp("lines.0.amountMinor", 8000)
	void := map[string]string{"kind": "void", "reason": "Created in error", "submissionKey": "EEEEEEEEEEEEEEEEEEEEEEEEEE"}
	staff.PostJSON(path+"/events", void).AssertForbidden()
	signedInAdmin.PostJSON(path+"/events", void).AssertRedirect(path)
	staff.PostJSON(path+"/payments", map[string]string{"amount": "20", "submissionKey": "FFFFFFFFFFFFFFFFFFFFFFFFFF"}).AssertUnprocessable().AssertInvalid("amount")
	staff.Get(workspace).AssertOK().AssertProp("events.0.kind", "void").AssertPropCount("events", 3)
	client.AssertDatabaseCount("visit_invoices", 1)
	client.AssertDatabaseCount("visit_invoice_lines", 1)
	client.AssertDatabaseEmpty("visit_payments")

	oldID, err := db.Table("visit_invoices").WhereEq("visit_id", visit).Value[uuid.UUID](ctx, "id")
	if err != nil {
		t.Fatal(err)
	}
	staff.PostJSON(path, map[string]string{"amount": "80", "currency": "EUR"}).AssertUnprocessable().AssertInvalid("amount")
	for range 2 {
		staff.PostJSON(path, map[string]any{"amount": "90", "currency": "EUR", "replacesId": oldID}).AssertRedirect(path)
	}
	client.AssertDatabaseCount("visit_invoices", 2)
	client.AssertDatabaseCount("visit_invoice_lines", 2)
	staff.Get(workspace).AssertOK().AssertProp("invoice.replacesId", oldID).AssertProp("invoice.totalMinor", 9000).
		AssertProp("invoice.paidMinor", 0).AssertPropCount("events", 0)
	staff.Get(fmt.Sprintf("%s&invoice=%s", workspace, oldID)).AssertOK().AssertProp("invoice.id", oldID).
		AssertProp("viewingInvoiceHistory", true).AssertPropCount("events", 3)
	staff.Get(workspace + "&invoice=9999").AssertNotFound()
	staff.PostJSON(path+"/payments", map[string]any{"amount": "20", "invoiceId": oldID, "submissionKey": "FFFFFFFFFFFFFFFFFFFFFFFFFF"}).
		AssertUnprocessable().AssertInvalid("amount")
	void["invoiceId"] = fmt.Sprint(oldID)
	signedInAdmin.PostJSON(path+"/events", void).AssertUnprocessable().AssertInvalid("invoiceEvent")
	client.AssertDatabaseEmpty("visit_payments")
	client.AssertDatabaseCount("visit_invoice_events", 3)
}
