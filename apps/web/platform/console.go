package platform

import (
	"context"

	"go.laravel.com/console"
	"go.laravel.com/inspiring"
	"go.laravel.com/schedule"
)

type inspire struct{}

func (*inspire) Name() string        { return "inspire" }
func (*inspire) Description() string { return "Display an inspiring quote" }

func (*inspire) Run(ctx context.Context, console *console.Console) error {
	console.Line(inspiring.Quote())

	return nil
}

func scheduleCommands(_ context.Context, scheduler *schedule.Schedule) {
	scheduler.Command("inspire").Hourly()
}
