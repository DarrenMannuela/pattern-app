package draft

import (
	"math"
	"strings"
	"testing"
)

func notchNamed(t *testing.T, p Piece, label string) Notch {
	t.Helper()
	for _, n := range p.Notches {
		if strings.HasPrefix(n.Label, label) {
			return n
		}
	}
	t.Fatalf("%s has no %q notch: %+v", p.Name, label, p.Notches)
	return Notch{}
}

func notchShirts() map[string]ShirtOptions {
	return map[string]ShirtOptions{
		"shop":          konveksiOpts(),
		"shop, women's": func() ShirtOptions { o := konveksiOpts(); o.Gender = "female"; return o }(),
		"classic yoke":  {Collar: true, CollarStyle: "convertible", SleeveStyle: "half", BackStyle: "yoke", FrontStyle: "placket", HemStyle: "curved"},
		"classic plain": {Collar: true, CollarStyle: "standing", SleeveStyle: "full", BackStyle: "plain", FrontStyle: "placket", Gender: "male"},
	}
}

// The sleeve's notches split its cap as the armhole is split: the shoulder
// point where the back armhole's length runs out (on the shop sleeve that
// is not the middle of the cap), the single front and double back notches
// at the same share of each side.
func TestNotchesMatchSleeveToArmhole(t *testing.T) {
	for name, opts := range notchShirts() {
		ps := FinishAll(DraftShirtSize("M", Measurements{}, opts))
		front, sleeve := pieceNamed(t, ps, "Shirt front"), pieceNamed(t, ps, "Sleeve")
		if front.Name == "" {
			front = pieceNamed(t, ps, "Bodice front")
		}
		fn := notchNamed(t, front, "front armhole")
		if fn.Count != 1 {
			t.Errorf("%s: front armhole notch x%d, want a single notch", name, fn.Count)
		}
		bu, _ := lmPoint(sleeve, "backUnderarm")
		fu, _ := lmPoint(sleeve, "frontUnderarm")
		cap := capPath(flattenPath(sleeve.PathData), bu, fu)
		c := pathLength(cap)
		along := func(n Notch) float64 { return distanceAlong(cap, point{n.X, n.Y}) }
		sh := along(notchNamed(t, sleeve, "shoulder point"))
		bk := along(notchNamed(t, sleeve, "back notches"))
		fr := c - along(notchNamed(t, sleeve, "front notch"))
		// The back armhole's share of the whole armhole decides the shoulder point.
		fa, _ := armholeOf(front)
		lf := pathLength(fa)
		lb := sh * (lf / (c - sh)) // implied by the shoulder point
		near(t, name+": back notch share of the back cap", bk/sh, notchArmholeShare, 0.03)
		near(t, name+": front notch share of the front cap", fr/(c-sh), notchArmholeShare, 0.03)
		if lb <= 0 {
			t.Errorf("%s: shoulder point at %.1f of a %.1f cap", name, sh, c)
		}
		if notchNamed(t, sleeve, "back notches").Count != 2 {
			t.Errorf("%s: the sleeve's back notch should be double", name)
		}
	}
	// On the shop sleeve the back armhole is longer, so the shoulder point
	// sits toward the front of the cap.
	ps := FinishAll(DraftShirtSize("M", Measurements{}, konveksiOpts()))
	sleeve := pieceNamed(t, ps, "Sleeve")
	if sh := notchNamed(t, sleeve, "shoulder point"); sh.X <= sleeve.Crown.X+1 {
		t.Errorf("shop sleeve shoulder notch at x %.1f, want toward the front of the %.1f crown", sh.X, sleeve.Crown.X)
	}
}

// Every notch is cut from the cutting line in and stops short of the
// sewing line; every size of every shirt gets its sleeve and collar notches.
func TestNotchCutsStayInTheAllowance(t *testing.T) {
	for name, opts := range notchShirts() {
		for _, size := range []string{"XS", "M", "XL", "3XL"} {
			for _, p := range FinishAll(DraftShirtSize(size, Measurements{}, opts)) {
				poly := flattenPath(p.PathData)
				for _, n := range p.Notches {
					if len(n.Lines) == 0 {
						t.Errorf("%s %s %s: %q has no cut", name, size, p.Name, n.Label)
						continue
					}
					for _, l := range n.Lines {
						outer, inner := point{l[0], l[1]}, point{l[2], l[3]}
						dOut, dIn := distToPolygon(outer, poly), distToPolygon(inner, poly)
						if dIn < 0.05 || dOut < dIn {
							t.Errorf("%s %s %s %q: cut from %.2f to %.2f off the sewing line", name, size, p.Name, n.Label, dOut, dIn)
						}
					}
				}
				if p.Name == "Sleeve" && len(p.Notches) < 3 {
					t.Errorf("%s %s: sleeve has %d notches", name, size, len(p.Notches))
				}
			}
		}
	}
}

// The collar's shoulder notch is the back neck's length from centre back.
func TestCollarShoulderNotch(t *testing.T) {
	ps := FinishAll(DraftShirtSize("M", Measurements{}, konveksiOpts()))
	back, collar := pieceNamed(t, ps, "Shirt back"), pieceNamed(t, ps, "Standing collar")
	bpoly := flattenPath(back.PathData)
	cb, _ := foldEnd(bpoly, false)
	np, _ := lmPoint(back, "neckPoint")
	backNeck := pathLength(shortPath(bpoly, cb, np))
	cpoly := flattenPath(collar.PathData)
	ccb, _ := foldEnd(cpoly, true)
	sh := notchNamed(t, collar, "shoulder point")
	near(t, "collar shoulder notch from centre back", distanceAlong(awayFromFold(cpoly, ccb), point{sh.X, sh.Y}), backNeck, 0.3)
}

// Notches follow a hand edit: raising the sleeve's crown moves its shoulder
// notch up with it.
func TestNotchesFollowHandEdits(t *testing.T) {
	edits := []PieceEdit{{Piece: "Sleeve", Nodes: []NodeEdit{{I: 0, Dy: -1}}}}
	before := pieceNamed(t, FinishAll(DraftShirtSize("M", Measurements{}, konveksiOpts())), "Sleeve")
	after := pieceNamed(t, FinishAll(ApplyEdits(DraftShirtSize("M", Measurements{}, konveksiOpts()), edits)), "Sleeve")
	b, a := notchNamed(t, before, "back notches"), notchNamed(t, after, "back notches")
	if math.Abs(a.Y-b.Y) < 0.05 && math.Abs(a.X-b.X) < 0.05 {
		t.Errorf("the back notch didn't move with the edit: %+v", a)
	}
}

// distanceAlong is how far along a path the point nearest q is.
func distanceAlong(path []point, q point) float64 {
	best, at, run := math.Inf(1), 0.0, 0.0
	for i := 1; i < len(path); i++ {
		a, b := path[i-1], path[i]
		l := math.Sqrt(dist2(a, b))
		if d := distToSegment(q, a, b); d < best {
			best = d
			t := 0.0
			if l > 0 {
				t = math.Max(0, math.Min(1, ((q.x-a.x)*(b.x-a.x)+(q.y-a.y)*(b.y-a.y))/(l*l)))
			}
			at = run + t*l
		}
		run += l
	}
	return at
}

func distToPolygon(q point, poly []point) float64 {
	best := math.Inf(1)
	for i := range poly {
		best = math.Min(best, distToSegment(q, poly[i], poly[(i+1)%len(poly)]))
	}
	return best
}

// On a wide, short sleeve the way round the hem between the underarm
// points can be shorter than the way over the cap. The balance notches
// still belong on the cap: above the underarm line, never on the hem.
func TestSleeveNotchesStayOnTheCap(t *testing.T) {
	for _, bust := range []float64{96, 108, 120, 128} {
		for _, ua := range []float64{30, 34, 38} {
			m := Measurements{Bust: bust, Waist: bust - 8, BackWaistLength: 44, Shoulder: 14, Neck: 40, Ease: 10, SleeveLength: 60, UpperArm: ua, Wrist: 18}
			for _, opts := range []ShirtOptions{
				{Collar: true, SleeveStyle: "half"},
				{Collar: true, CollarStyle: "standing", SleeveStyle: "half", FrontStyle: "placket"},
			} {
				for _, p := range FinishAll(DraftShirt(m, opts)) {
					if p.Name != "Sleeve" {
						continue
					}
					bu, okB := lmPoint(p, "backUnderarm")
					fu, okF := lmPoint(p, "frontUnderarm")
					if !okB || !okF {
						t.Fatalf("sleeve without underarm landmarks")
					}
					under := math.Min(bu.y, fu.y)
					for _, n := range p.Notches {
						if strings.HasPrefix(n.Label, "hem fold") {
							continue
						}
						if n.Y > under {
							t.Errorf("bust %.0f, upper arm %.0f: %q at y %.1f, below the underarm line %.1f (on the hem)", bust, ua, n.Label, n.Y, under)
						}
					}
				}
			}
		}
	}
}
