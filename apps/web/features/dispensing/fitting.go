package dispensing

import (
	"regexp"
	"strconv"
	"strings"

	"go.laravel.com/validation"
)

type fittingDetails struct {
	Right   eyeFitting `json:"right"`
	Left    eyeFitting `json:"left"`
	Tint    string     `json:"tint,omitempty"`
	Coating string     `json:"coating,omitempty"`
}

type eyeFitting struct {
	PD            string `json:"pd,omitempty"`
	SegmentHeight string `json:"segmentHeight,omitempty"`
	OpticalCentre string `json:"opticalCentre,omitempty"`
	Prism         string `json:"prism,omitempty"`
	PrismBase     string `json:"prismBase,omitempty"`
}

var fittingDecimal = regexp.MustCompile(`^[0-9]{1,2}(\.[0-9]{1,2})?$`)

func (fitting *fittingDetails) check() validation.Errors {
	var invalid validation.Errors
	for _, entry := range []struct {
		name string
		eye  *eyeFitting
	}{{"right", &fitting.Right}, {"left", &fitting.Left}} {
		for _, field := range []struct {
			name  string
			value *string
		}{{"pd", &entry.eye.PD}, {"segmentHeight", &entry.eye.SegmentHeight}, {"opticalCentre", &entry.eye.OpticalCentre}, {"prism", &entry.eye.Prism}} {
			*field.value = strings.TrimSpace(*field.value)
			if *field.value != "" && !fittingDecimal.MatchString(*field.value) {
				invalid.Add("fitting."+entry.name+"."+field.name, "Enter a value from 0 to 99.99 with at most two decimal places.")
			}
		}
		base := entry.eye.PrismBase
		prism, err := strconv.ParseFloat(entry.eye.Prism, 64)
		key := "fitting." + entry.name + ".prismBase"
		switch {
		case base != "" && base != "in" && base != "out" && base != "up" && base != "down":
			invalid.Add(key, "Choose a valid prism base direction.")
		case err == nil && prism > 0 && base == "":
			invalid.Add(key, "Choose a base direction for nonzero prism.")
		case (entry.eye.Prism == "" || (err == nil && prism == 0)) && base != "":
			invalid.Add(key, "Leave base direction blank when there is no prism.")
		}
	}
	for label, text := range map[string]*string{"tint": &fitting.Tint, "coating": &fitting.Coating} {
		*text = strings.TrimSpace(*text)
		if len([]rune(*text)) > 100 {
			invalid.Add("fitting."+label, "Use 100 characters or fewer.")
		}
	}
	return invalid
}
