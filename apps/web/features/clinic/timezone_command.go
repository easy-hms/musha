package clinic

import (
	"context"

	laravel "go.laravel.com"
	"go.laravel.com/console"
)

type SetTimezoneCommand struct{}

func (*SetTimezoneCommand) Name() string { return "clinic:timezone" }
func (*SetTimezoneCommand) Description() string {
	return "Set the timezone the clinic's days and local times follow"
}

func (*SetTimezoneCommand) Arguments() []laravel.Argument {
	return []laravel.Argument{{Name: "TIMEZONE", Description: "An IANA timezone, such as Africa/Harare", Required: true}}
}

func (*SetTimezoneCommand) Run(ctx context.Context, terminal *console.Console) error {
	if err := SetTimezone(ctx, terminal.Args[0]); err != nil {
		return err
	}
	terminal.Successf("The clinic now follows %s.", terminal.Args[0])
	return nil
}
