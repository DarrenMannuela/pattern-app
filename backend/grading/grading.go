// Package grading turns one drafted sample size into a full adult
// size run, by applying standard grade increments to the base body
// measurements before handing each size's measurements back to the
// draft package. It's pure arithmetic (fixed cm delta per size step)
// — the same "grade rule" a patternmaker would keep on an index card
// and apply by hand, just automated so every size in the run stays
// consistent and doesn't need re-drafting from scratch.
//
// IMPORTANT: the deltas in DefaultAdultGradeRule are typical
// ready-to-wear/uniform grading increments, not a fitted grade rule
// for any specific body type or garment. Treat a generated size run
// as a strong starting point — spot-check S and XL against a real
// fit before cutting a full production order.
package grading

import (
	"fmt"

	"patternapp/backend/draft"
)

// StandardAdultSizes is the default adult size run, smallest to
// largest. Order matters: grading steps are counted along this list.
var StandardAdultSizes = []string{"S", "M", "L", "XL", "XXL", "XXXL"}

// GradeRule is the additive change applied to each measurement per
// single size step (e.g. S->M is one step, S->L is two steps).
type GradeRule struct {
	Bust            float64 `json:"bust"`
	Waist           float64 `json:"waist"`
	Shoulder        float64 `json:"shoulder"`
	Neck            float64 `json:"neck"`
	BackWaistLength float64 `json:"backWaistLength"`
	SleeveLength    float64 `json:"sleeveLength"`
	UpperArm        float64 `json:"upperArm"`
	Wrist           float64 `json:"wrist"`
	Hip             float64 `json:"hip"`
	Rise            float64 `json:"rise"`
	Inseam          float64 `json:"inseam"`
	SkirtLength     float64 `json:"skirtLength"`
}

// DefaultAdultGradeRule is a standard adult uniform/ready-to-wear
// grade: chest, waist and hip grow 4cm per size step, shoulder and neck
// 1cm, and torso length 1.5cm — the increments commonly used for
// men's/unisex woven-shirt size runs. Override it if your supplier
// or spec sheet uses a different grade.
var DefaultAdultGradeRule = GradeRule{
	Bust:            4,
	Waist:           4,
	Shoulder:        1,
	Neck:            1,
	BackWaistLength: 1.5,
	SleeveLength:    1.0,
	UpperArm:        1.5,
	Wrist:           0.5,
	// The hip grows with the chest. It wasn't graded at all before, so every
	// size had the base size's hip — and a shirt's hem, which has to go over
	// the hip, was sized from the wrong hip on every size but the base.
	Hip: 4,
	// Body rise grows about 0.4 cm per 4 cm of hip (Aldrich-style menswear
	// chart: rise 26.8-28.0 over chest 88-100). Inseam and skirt length
	// follow height, not girth, so they stay as measured.
	Rise: 0.4,
}

func sizeIndex(sizes []string, label string) int {
	for i, s := range sizes {
		if s == label {
			return i
		}
	}
	return -1
}

// GradeMeasurements derives the measurements for each size in
// wantSizes from base (anchored at baseSize), by applying rule scaled
// by how many steps away each target size is along sizeOrder. base is
// filled in with draft.Defaults first, so a caller can supply only
// the measurements they know and still get a sensible full run.
func GradeMeasurements(base draft.Measurements, sizeOrder []string, baseSize string, rule GradeRule, wantSizes []string) (map[string]draft.Measurements, error) {
	base = draft.Defaults(base)

	bi := sizeIndex(sizeOrder, baseSize)
	if bi == -1 {
		return nil, fmt.Errorf("unknown base size %q", baseSize)
	}

	out := make(map[string]draft.Measurements, len(wantSizes))
	for _, sz := range wantSizes {
		si := sizeIndex(sizeOrder, sz)
		if si == -1 {
			return nil, fmt.Errorf("unknown size %q", sz)
		}
		steps := float64(si - bi)
		m := base
		m.Bust += steps * rule.Bust
		m.Waist += steps * rule.Waist
		m.Shoulder += steps * rule.Shoulder
		m.Neck += steps * rule.Neck
		m.BackWaistLength += steps * rule.BackWaistLength
		m.SleeveLength += steps * rule.SleeveLength
		m.UpperArm += steps * rule.UpperArm
		m.Wrist += steps * rule.Wrist
		m.Hip += steps * rule.Hip
		m.Rise += steps * rule.Rise
		m.Inseam += steps * rule.Inseam
		m.SkirtLength += steps * rule.SkirtLength
		out[sz] = m
	}
	return out, nil
}
