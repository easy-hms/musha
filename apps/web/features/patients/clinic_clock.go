package patients

import (
	"context"
	"time"

	"go.laravel.com/date"

	"app/features/clinic"
)

type clinicTimeKey struct{}

func WithClinicTime(ctx context.Context, at time.Time) context.Context {
	return context.WithValue(ctx, clinicTimeKey{}, at)
}

func ClinicNow(ctx context.Context) time.Time {
	if at, fixed := ctx.Value(clinicTimeKey{}).(time.Time); fixed {
		return at.In(clinic.Location(ctx))
	}
	return date.Now(ctx).In(clinic.Location(ctx))
}
