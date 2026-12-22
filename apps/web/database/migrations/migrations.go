package migrations

import "go.laravel.com/db"

var All = []db.Migration{
	{Name: "0001_01_01_000000_create_users_table", Run: createUsersTable},
	{Name: "0001_01_01_000001_create_sessions_table", Run: createSessionsTable},
	{Name: "0001_01_01_000002_create_cache_table", Run: createCacheTable},
	{Name: "0001_01_01_000003_create_jobs_table", Run: createJobsTable},
	{Name: "2026_12_20_000000_create_consultation_workflow", Run: createConsultationWorkflow},
	{Name: "2026_12_20_000001_add_patient_intake_and_exam_drafts", Run: addPatientIntakeAndExamDrafts},
	{Name: "2026_12_20_000002_add_patient_contacts", Run: addPatientContacts},
	{Name: "2026_12_20_000003_add_intake_details", Run: addIntakeDetails},
	{Name: "2026_12_20_000004_add_patient_dashboard", Run: addPatientDashboard},
	{Name: "2026_12_20_000005_add_structured_optometry_exam", Run: addStructuredOptometryExam},
	{Name: "2026_12_20_000006_add_exam_health_findings", Run: addExamHealthFindings},
	{Name: "2026_12_20_000007_add_prescriptions", Run: addPrescriptions},
	{Name: "2026_12_20_000008_add_consultation_billing", Run: addConsultationBilling},
	{Name: "2026_12_20_000009_add_dispensing", Run: addDispensing},
	{Name: "2026_12_20_000010_add_staff_access_lifecycle", Run: addStaffAccessLifecycle},
	{Name: "2026_12_20_000011_add_lab_orders", Run: addLabOrders},
	{Name: "2026_12_20_000012_add_appointment_outcomes", Run: addAppointmentOutcomes},
	{Name: "2026_12_20_000013_add_billing_exceptions", Run: addBillingExceptions},
	{Name: "2026_12_20_000014_add_clinical_follow_up", Run: addClinicalFollowUp},
	{Name: "2026_12_20_000015_add_prescription_revisions", Run: addPrescriptionRevisions},
	{Name: "2026_12_20_000016_add_patient_maintenance", Run: addPatientMaintenance},
	{Name: "2026_12_21_000017_add_order_fitting_and_handover", Run: addOrderFittingAndHandover},
	{Name: "2026_12_21_000018_add_lab_fulfillment", Run: addLabFulfillment},
	{Name: "2026_12_21_000019_allow_visit_replacements", Run: allowVisitReplacements},
	{Name: "2026_12_21_000020_add_staff_password_setup", Run: addStaffPasswordSetup},
	{Name: "2026_12_21_000021_add_clinic_installation", Run: addClinicInstallation},
	{Name: "2026_12_22_000022_add_staff_setup_links", Run: addStaffSetupLinks},
}
