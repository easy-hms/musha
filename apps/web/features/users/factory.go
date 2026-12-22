package users

import (
	"go.laravel.com/factory"
)

var Factory = factory.New(func(fake *factory.Faker) User {
	return User{
		Name:            fake.Name(),
		Email:           fake.Unique().Email(),
		EmailVerifiedAt: new(fake.Now()),
		Password:        fake.Password(),
		Role:            Staff,
	}
})

func Unverified(_ *factory.Faker, user *User) {
	user.EmailVerifiedAt = nil
}
