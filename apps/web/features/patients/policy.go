package patients

import (
	"context"

	"app/features/users"
)

func editPatient(ctx context.Context, user *users.User) error { return users.StaffAccess(ctx, user) }

func manageAppointments(ctx context.Context, user *users.User) error {
	return users.StaffAccess(ctx, user)
}

func viewReferralReason(ctx context.Context, user *users.User) error {
	return users.ViewClinicalVisit(ctx, user)
}
