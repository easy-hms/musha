package platform

import (
	"context"
	"log/slog"
)

type ExampleEvent struct {
	ID uint64
}

func handleExample(ctx context.Context, event ExampleEvent) error {
	slog.InfoContext(ctx, "Example event received", "id", event.ID)

	return nil
}
