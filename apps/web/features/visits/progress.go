package visits

import (
	"context"
	"uuid"

	"go.laravel.com/db"
)

const progressCase = `CASE
 WHEN visits.stage <> 'consultation_completed' THEN 'consultation'
 WHEN EXISTS (SELECT 1 FROM dispensing_orders JOIN lab_orders ON lab_orders.dispensing_order_id = dispensing_orders.id
   WHERE dispensing_orders.visit_id = visits.id AND lab_orders.handed_over_at IS NOT NULL) THEN 'complete'
 WHEN EXISTS (SELECT 1 FROM dispensing_orders JOIN lab_orders ON lab_orders.dispensing_order_id = dispensing_orders.id
   WHERE dispensing_orders.visit_id = visits.id AND lab_orders.fulfillment_status IN ('ready', 'notified', 'in_transit')) THEN 'handover'
 WHEN EXISTS (SELECT 1 FROM dispensing_orders JOIN lab_orders ON lab_orders.dispensing_order_id = dispensing_orders.id
   WHERE dispensing_orders.visit_id = visits.id AND lab_orders.fulfillment_status <> 'cancelled') THEN 'lab_fulfillment'
 WHEN EXISTS (SELECT 1 FROM dispensing_orders JOIN lab_orders ON lab_orders.dispensing_order_id = dispensing_orders.id
   WHERE dispensing_orders.visit_id = visits.id AND dispensing_orders.cancelled_at IS NULL AND lab_orders.fulfillment_status = 'cancelled') THEN 'lab_recovery'
 WHEN EXISTS (SELECT 1 FROM dispensing_orders JOIN visit_invoices ON visit_invoices.id = dispensing_orders.invoice_id
   WHERE dispensing_orders.visit_id = visits.id AND dispensing_orders.confirmed_at IS NOT NULL
     AND dispensing_orders.cancelled_at IS NULL AND visit_invoices.voided_at IS NULL
     AND visit_invoices.total_minor = visit_invoices.paid_minor) THEN 'lab'
 WHEN EXISTS (SELECT 1 FROM dispensing_orders WHERE dispensing_orders.visit_id = visits.id AND confirmed_at IS NOT NULL AND cancelled_at IS NULL) THEN 'payment_due'
 WHEN EXISTS (SELECT 1 FROM dispensing_orders WHERE dispensing_orders.visit_id = visits.id AND cancelled_at IS NULL) THEN 'dispensing'
 WHEN EXISTS (SELECT 1 FROM dispensing_orders WHERE dispensing_orders.visit_id = visits.id AND cancelled_at IS NOT NULL) THEN 'cancelled'
 ELSE 'consultation_done' END`

const progressSQL = progressCase + " AS progress"

func ReadProgress(ctx context.Context, visitID uuid.UUID) (string, error) {
	result, err := db.Table("visits").WhereEq("id", visitID).SelectRaw(progressSQL).First[struct{ Progress string }](ctx)
	return result.Progress, err
}

func AwaitingStaff(ctx context.Context) (int, error) {
	return db.Table("visits").WhereNotNull("patient_id").
		WhereRaw(`((` + progressCase + `) IN ('consultation', 'dispensing', 'lab', 'lab_recovery', 'handover')
		OR EXISTS (SELECT 1 FROM dispensing_orders JOIN lab_orders ON lab_orders.dispensing_order_id = dispensing_orders.id
			WHERE dispensing_orders.visit_id = visits.id AND dispensing_orders.cancelled_at IS NULL
			  AND lab_orders.handed_over_at IS NULL AND lab_orders.fulfillment_status IN ('queued', 'received', 'remake')))
		`).Count(ctx)
}
