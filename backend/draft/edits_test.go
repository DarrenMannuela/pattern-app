package draft

import (
	"encoding/json"
	"math"
	"testing"
)

func shopSleeve(t *testing.T, size string, edits []PieceEdit) (Piece, Summary) {
	t.Helper()
	opts := konveksiOpts()
	ps := FinishAll(ApplyEdits(DraftShirtSize(size, Measurements{}, opts), edits))
	return pieceNamed(t, ps, "Sleeve"), Summarize(ps, Measurements{})
}

func checkNamed(s Summary, label string) (Check, bool) {
	for _, c := range s.Checks {
		if c.Label == label {
			return c, true
		}
	}
	return Check{}, false
}

// Moving the sleeve's crown (point 0) up 1cm on every size: the cap stands
// 1cm higher, the named points follow, the cap check sees the longer cap,
// and the edit is reported as applied.
func TestHandEditRaisesTheSleeveCap(t *testing.T) {
	edits := []PieceEdit{{Piece: "Sleeve", Nodes: []NodeEdit{{I: 0, Dy: -1}}}}
	for _, size := range []string{"S", "M", "XL"} {
		before, sBefore := shopSleeve(t, size, nil)
		after, sAfter := shopSleeve(t, size, edits)
		if !after.Edited || after.EditSkipped != "" {
			t.Fatalf("%s: edited %v, skipped %q", size, after.Edited, after.EditSkipped)
		}
		// The piece is moved back to the top edge, so the cap shows as the
		// underarm points sitting 1cm lower.
		capB := before.Landmarks["backUnderarm"].Y - before.Crown.Y
		capA := after.Landmarks["backUnderarm"].Y - after.Crown.Y
		near(t, size+" cap height", capA-capB, 1, 0.05)
		near(t, size+" sleeve height", after.Height-before.Height, 1, 0.05)
		cb, _ := checkNamed(sBefore, "Sleeve cap fits the armhole")
		ca, _ := checkNamed(sAfter, "Sleeve cap fits the armhole")
		if cb.Detail == ca.Detail {
			t.Errorf("%s: the cap check didn't see the edit: %s", size, ca.Detail)
		}
		if c, ok := checkNamed(sAfter, "Hand edits applied"); !ok || !c.OK {
			t.Errorf("%s: hand edit check %+v", size, c)
		}
		if _, ok := checkNamed(sBefore, "Hand edits applied"); ok {
			t.Errorf("%s: an unedited pattern reports hand edits", size)
		}
	}
}

// A point on the fold only slides along it.
func TestHandEditKeepsTheFold(t *testing.T) {
	front := pieceNamed(t, DraftShirtSize("M", Measurements{}, konveksiOpts()), "Shirt back")
	if front.FoldEdge != "left" {
		t.Fatal("the shop back should be drafted on a fold")
	}
	o, _ := parseOutline(front.PathData)
	nodes := nodesOf(o)
	fold := -1
	for k := 0; k < nodes.count(); k++ {
		if math.Abs(nodes.anchor(k).x) < 0.05 {
			fold = k
			break
		}
	}
	if fold < 0 {
		t.Fatal("no point on the fold")
	}
	edited := ApplyEdits([]Piece{front}, []PieceEdit{{Piece: "Shirt back", Nodes: []NodeEdit{{I: fold, Dx: 3, Dy: 1}}}})[0]
	o2, _ := parseOutline(edited.PathData)
	got := nodesOf(o2).anchor(fold)
	if math.Abs(got.x) > 0.05 || math.Abs(got.y-nodes.anchor(fold).y-1) > 0.05 {
		t.Errorf("fold point moved to %+v, want x 0 and 1cm down from %+v", got, nodes.anchor(fold))
	}
}

// An edit that doesn't fit the piece in some size is left out there, and
// the check says so.
func TestHandEditThatDoesntFitIsReported(t *testing.T) {
	_, s := shopSleeve(t, "M", []PieceEdit{{Piece: "Sleeve", Nodes: []NodeEdit{{I: 999, Dy: 1}}}})
	c, ok := checkNamed(s, "Hand edits applied")
	if !ok || c.OK {
		t.Fatalf("want a failing hand edit check, got %+v", c)
	}
}

// The darts of a fitted front: a leg on the outline moves with it, the tip
// stays.
func TestHandEditMovesDartLegs(t *testing.T) {
	opts := ShirtOptions{Gender: "female", Collar: true, CollarStyle: "convertible", SleeveStyle: "half", DartPosition: "side"}
	front := pieceNamed(t, DraftShirtSize("M", Measurements{}, opts), "Bodice front")
	di := -1
	for i, d := range front.Darts {
		if len(d) == 3 {
			di = i
		}
	}
	if di < 0 {
		t.Fatal("no side dart on this front")
	}
	o, _ := parseOutline(front.PathData)
	nodes := nodesOf(o)
	leg, tip := front.Darts[di][0], front.Darts[di][1]
	k := -1
	for i := 0; i < nodes.count(); i++ {
		if a := nodes.anchor(i); math.Hypot(a.x-leg.X, a.y-leg.Y) < 0.05 {
			k = i
		}
	}
	if k < 0 {
		t.Skip("the dart leg isn't a point of the outline")
	}
	edited := ApplyEdits([]Piece{front}, []PieceEdit{{Piece: "Bodice front", Nodes: []NodeEdit{{I: k, Dx: 1}}}})[0]
	if edited.EditSkipped != "" {
		t.Fatal(edited.EditSkipped)
	}
	near(t, "dart leg x", edited.Darts[di][0].X-leg.X, 1, 0.05)
	near(t, "dart tip x", edited.Darts[di][1].X, tip.X, 0.05)
	// The front keeps its drafted origin: its button extension left of 0.
	near(t, "front's left edge", edited.Landmarks["underarm"].X-front.Landmarks["underarm"].X, 0, 0.05)
}

// Edits are kept with a revision's options.
func TestHandEditsRoundTrip(t *testing.T) {
	opts := konveksiOpts()
	opts.Edits = []PieceEdit{{Piece: "Sleeve", Nodes: []NodeEdit{{I: 0, Dy: -1, Out: &[2]float64{2, 0}}}}}
	b, err := json.Marshal(opts)
	if err != nil {
		t.Fatal(err)
	}
	var back ShirtOptions
	if err := json.Unmarshal(b, &back); err != nil {
		t.Fatal(err)
	}
	if len(back.Edits) != 1 || back.Edits[0].Nodes[0].Dy != -1 || back.Edits[0].Nodes[0].Out[0] != 2 {
		t.Errorf("round trip lost the edits: %s", b)
	}
}
