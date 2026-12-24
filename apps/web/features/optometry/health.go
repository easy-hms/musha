package optometry

import (
	"fmt"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
)

type BinocularVision struct {
	CoverDistance *string `json:"coverDistance" db:"binocular_cover_distance"`
	CoverNear     *string `json:"coverNear" db:"binocular_cover_near"`
	NearPoint     *string `json:"nearPoint" db:"binocular_near_point"`
	Stereopsis    *string `json:"stereopsis" db:"binocular_stereopsis"`
	ColourVision  *string `json:"colourVision" db:"binocular_colour_vision"`
	Contrast      *string `json:"contrast" db:"binocular_contrast"`
	Notes         *string `json:"notes" db:"binocular_notes"`
}

func (vision *BinocularVision) Rules() validation.Rules {
	return validation.For(vision,
		rule.Field(&vision.CoverDistance, rule.Max(200)), rule.Field(&vision.CoverNear, rule.Max(200)),
		rule.Field(&vision.NearPoint, rule.Max(200)), rule.Field(&vision.Stereopsis, rule.Max(200)),
		rule.Field(&vision.ColourVision, rule.Max(200)), rule.Field(&vision.Contrast, rule.Max(200)),
		rule.Field(&vision.Notes, rule.Max(2000)),
	)
}

func (vision BinocularVision) values() db.Values {
	return db.Values{
		"binocular_cover_distance": vision.CoverDistance, "binocular_cover_near": vision.CoverNear,
		"binocular_near_point": vision.NearPoint, "binocular_stereopsis": vision.Stereopsis,
		"binocular_colour_vision": vision.ColourVision, "binocular_contrast": vision.Contrast, "binocular_notes": vision.Notes,
	}
}

type OcularFinding struct {
	Eye           string  `json:"eye"`
	NotExamined   bool    `json:"notExamined" db:"not_examined"`
	Anterior      *string `json:"anterior"`
	OpticNerve    *string `json:"opticNerve" db:"optic_nerve"`
	Retina        *string `json:"retina"`
	IOPHundredths *int64  `json:"iopHundredths" db:"iop_hundredths"`
	IOPMethod     *string `json:"iopMethod" db:"iop_method"`
	IOPTime       *string `json:"iopTime" db:"iop_time"`
}

type ocularInput struct {
	Eye         string  `json:"eye"`
	NotExamined bool    `json:"notExamined"`
	Anterior    *string `json:"anterior"`
	OpticNerve  *string `json:"opticNerve"`
	Retina      *string `json:"retina"`
	IOP         *string `json:"iop"`
	IOPMethod   *string `json:"iopMethod"`
	IOPTime     *string `json:"iopTime"`
}

func (finding *ocularInput) Rules() validation.Rules {
	return validation.For(finding,
		rule.Field(&finding.Eye, rule.Required, rule.In("right", "left")),
		rule.Field(&finding.Anterior, rule.Max(2000)), rule.Field(&finding.OpticNerve, rule.Max(2000)),
		rule.Field(&finding.Retina, rule.Max(2000)),
		rule.Field(&finding.IOP, rule.Regex(`^[0-9]{1,3}(\.[0-9]{1,2})?$`)),
		rule.Field(&finding.IOPMethod, rule.Max(100)), rule.Field(&finding.IOPTime, rule.Max(5)),
	)
}

func (finding ocularInput) hasFindings() bool {
	return finding.Anterior != nil || finding.OpticNerve != nil || finding.Retina != nil ||
		finding.IOP != nil || finding.IOPMethod != nil || finding.IOPTime != nil
}

func (finding ocularInput) values(examID uuid.UUID) db.Values {
	return db.Values{
		"exam_id": examID, "eye": finding.Eye, "not_examined": finding.NotExamined,
		"anterior": finding.Anterior, "optic_nerve": finding.OpticNerve, "retina": finding.Retina,
		"iop_hundredths": PowerHundredths(finding.IOP), "iop_method": finding.IOPMethod, "iop_time": finding.IOPTime,
	}
}

func checkOcular(eyes []ocularInput, invalid *validation.Errors) {
	seen := make(map[string]bool)
	for index, finding := range eyes {
		if seen[finding.Eye] {
			invalid.Add("ocular", "Record ocular health only once for each eye.")
			return
		}
		seen[finding.Eye] = true
		prefix := fmt.Sprintf("ocular.%d.", index)
		if finding.NotExamined && finding.hasFindings() {
			invalid.Add(prefix+"notExamined", "Clear the findings before marking this eye as not examined.")
		}
		if finding.IOP == nil && (finding.IOPMethod != nil || finding.IOPTime != nil) {
			invalid.Add(prefix+"iop", "Enter an IOP reading before adding its method or time.")
		}
		if finding.IOPTime != nil {
			clock, err := time.Parse("15:04", *finding.IOPTime)
			if err != nil || clock.Format("15:04") != *finding.IOPTime {
				invalid.Add(prefix+"iopTime", "Enter a valid clinic-local time.")
			}
		}
	}
}
