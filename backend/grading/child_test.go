package grading

import (
	"testing"

	"patternapp/backend/draft"
)

// A child's run with no lower-body measurements must not fall back to an
// adult's: the hip once came out at 93-108 on ages 6-12 (flaring a 66 cm
// shirt out to a 98 cm hem), and trousers got an adult 26 cm rise and a
// 75 cm inseam.
func TestChildGradingUsesChildLowerBody(t *testing.T) {
	sizes, err := GradeChildMeasurements(DefaultChildBase, StandardChildSizes, "8", StandardChildSizes)
	if err != nil {
		t.Fatal(err)
	}
	for _, age := range StandardChildSizes {
		m := sizes[age]
		if m.Hip > m.Bust+8 {
			t.Errorf("age %s: hip %.1f on a %.1f chest", age, m.Hip, m.Bust)
		}
		if m.Rise < 15 || m.Rise > 23 {
			t.Errorf("age %s: rise %.1f, want a child's (15-23)", age, m.Rise)
		}
		if m.Inseam < 45 || m.Inseam > 72 {
			t.Errorf("age %s: inseam %.1f, want a child's (45-72)", age, m.Inseam)
		}
		if m.SkirtLength < 30 || m.SkirtLength > 50 {
			t.Errorf("age %s: skirt %.1f, want a child's (30-50)", age, m.SkirtLength)
		}
	}
	if sizes["12"].Inseam <= sizes["6"].Inseam || sizes["12"].Rise <= sizes["6"].Rise {
		t.Errorf("inseam and rise should grow with age: 6 %+v, 12 %+v", sizes["6"], sizes["12"])
	}

	// Only the chest given (the usual case from the size table): the rest
	// still comes from the child's base.
	sizes, err = GradeChildMeasurements(draft.Measurements{Bust: 60}, StandardChildSizes, "8", []string{"6"})
	if err != nil {
		t.Fatal(err)
	}
	if h := sizes["6"].Hip; h > 70 {
		t.Errorf("age 6 with only a chest: hip %.1f, want a child's", h)
	}
}
