package platform_test

import (
	"testing"

	"app/tests"
)

func TestMissingWebPageRendersSharedErrorPage(t *testing.T) {
	client := tests.New(t)
	client.Get("/missing-page").AssertNotFound().AssertInertia("ui/error").AssertProp("error.status", 404)
}
