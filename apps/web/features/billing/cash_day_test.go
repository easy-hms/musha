package billing

import (
	"testing"
	"time"
)

func TestCashDayPreservesDaylightSavingBoundaries(t *testing.T) {
	location, err := time.LoadLocation("Europe/Berlin")
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2025, time.October, 27, 12, 0, 0, 0, location)
	for _, scenario := range []struct {
		day      string
		duration time.Duration
	}{
		{"2025-03-30", 23 * time.Hour}, {"2025-10-26", 25 * time.Hour},
	} {
		start, ok := cashDay(scenario.day, now)
		if !ok || start.AddDate(0, 0, 1).Sub(start) != scenario.duration {
			t.Fatalf("%s did not resolve to the expected %v local day", scenario.day, scenario.duration)
		}
	}
	if _, ok := cashDay("2025-10-28", now); ok {
		t.Fatal("future cash day was accepted")
	}
}
