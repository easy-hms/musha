package users

import (
	"context"
	"strconv"
	"time"

	"go.laravel.com/auth"
)

const (
	Staff     = "staff"
	Clinician = "clinician"
	Admin     = "admin"
)

type User struct {
	ID                    int64      `json:"id"`
	Name                  string     `json:"name"`
	Email                 string     `json:"email"`
	EmailVerifiedAt       *time.Time `json:"email_verified_at"`
	Password              string     `json:"-"`
	RememberToken         *string    `json:"-"`
	Role                  string     `json:"-" db:",default"`
	DisabledAt            *time.Time `json:"-" db:"disabled_at"`
	SessionGeneration     int64      `json:"-" db:"session_generation,default"`
	PasswordSetupRequired bool       `json:"-" db:",default"`
	CreatedAt             time.Time  `json:"created_at"`
	UpdatedAt             time.Time  `json:"updated_at"`
}

var _ auth.Authenticatable = User{}

func (u User) AuthIdentifier() string {
	return strconv.FormatInt(u.ID, 10)
}

func (u User) AuthPassword() string {
	return u.Password
}

func (u User) AuthRememberToken() string {
	if u.RememberToken == nil {
		return ""
	}

	return *u.RememberToken
}

func CurrentUser(ctx context.Context) *User {
	return auth.User[User](ctx)
}
