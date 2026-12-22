package welcome_test

import (
	"testing"

	laravel "go.laravel.com"

	"app/tests"
)

func TestTheWelcomePageRenders(t *testing.T) {
	client := tests.New(t)

	client.Get("/welcome").AssertOK().AssertInertia("features/welcome/page").AssertProp("laravelVersion", laravel.Version)
}
