package seeders

import (
	"context"

	laravel "go.laravel.com"

	"app/features/users"
)

var All = []laravel.Seeder{
	{Name: "database", Run: database, WithoutEvents: true},
}

func database(ctx context.Context) error {
	_, err := users.Factory.Create(ctx, func(user *users.User) {
		user.Name = "Test User"
		user.Email = "test@example.com"
	})

	return err
}
