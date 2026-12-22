package users

import (
	"strings"
	"testing"
)

func TestParseStaffCSVChecksRolesAndDuplicateRows(t *testing.T) {
	people, err := parseStaffCSV("\ufeffname,email,role\r\n\"Taylor, Alex\",TEST@Example.test,clinician\r\n")
	if err != nil || len(people) != 1 || people[0].Name != "Taylor, Alex" || people[0].Email != "test@example.test" {
		t.Fatalf("unexpected import: %+v, %v", people, err)
	}
	for _, scenario := range []struct{ content, expected string }{
		{"name,email,role,password\n", "Do not include passwords"},
		{"name,email,role\nA,a@example.test,admin", "role must be staff or clinician"},
		{"name,email,role\nA,a@example.test,staff\nB,A@Example.test,clinician", "appears more than once"},
		{"name,email,role\nA,not-an-email,staff", "valid email address"},
		{"name,email,role\n", "Add at least one staff row"},
	} {
		if _, err := parseStaffCSV(scenario.content); err == nil || !strings.Contains(err.Error(), scenario.expected) {
			t.Errorf("expected %q, got %v", scenario.expected, err)
		}
	}
}
