package patients

import (
	"context"
	"time"

	"go.laravel.com/date"
)

type clinicTimeKey struct{}

func WithClinicTime(ctx context.Context, at time.Time) context.Context {
	return context.WithValue(ctx, clinicTimeKey{}, at)
}

func ClinicNow(ctx context.Context) time.Time {
	if at, fixed := ctx.Value(clinicTimeKey{}).(time.Time); fixed {
		return at
	}
	return date.Now(ctx).In(time.Local)
}
