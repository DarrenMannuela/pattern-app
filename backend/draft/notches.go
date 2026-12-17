package draft

import (
	"math"
	"strings"
)

// NOTCHES. The small cuts in a pattern's edge that tell the sewer which
// points meet: the sleeve's front (one notch) and back (two notches) on the
// armhole's, the sleeve's shoulder point on the shoulder seam, the collar's
// centre back and shoulder points on the neckline, the fold of a hem or a
// facing. Without them the sleeve can go in the wrong way round, and the
// sleeve's shoulder point, which is not the middle of the cap when the front
// and back armholes differ (the shop's are 22.4 and 26.7), is a guess.
//
// Notches are placed on the sewing line by addNotches (after any hand edits,
// so they follow the edited shape), and Finish turns each into its cut: a
// short line from the cutting line in, never as far as the sewing line.

// Notch is one balance mark: where it sits on the sewing line, whether it is
// a single or a double notch, and what it matches. Lines are its cuts, from
// the cutting line inward, in sewing-line coordinates (set by Finish).
type Notch struct {
	X     float64      `json:"x"`
	Y     float64      `json:"y"`
	Count int          `json:"count"`
	Label string       `json:"label"`
	Lines [][4]float64 `json:"lines,omitempty"`
}

// The front sleeve notch sits this far up the armhole from the underarm, and
// the back one (two notches) the same share of the back armhole.
const notchArmholeShare = 0.35

func (p *Piece) addNotch(q point, count int, label string) {
	p.Notches = append(p.Notches, Notch{X: round1(q.x), Y: round1(q.y), Count: count, Label: label})
}

// addNotches marks one size's pieces.
func addNotches(ps []Piece) []Piece {
	out := append([]Piece(nil), ps...)
	find := func(names ...string) *Piece {
		for _, n := range names {
			for i := range out {
				if out[i].Name == n {
					return &out[i]
				}
			}
		}
		return nil
	}
	front := find("Shirt front", "Bodice front")
	back := find("Shirt back", "Bodice back")
	yoke := find("Yoke")
	sleeve := find("Sleeve", "Child sleeve")

	// The armholes, from the underarm up to the shoulder.
	var lf, lb float64
	if front != nil && back != nil {
		fa, okF := armholeOf(*front)
		var backParts []armholePart
		if yoke != nil {
			if ya, ok := back.Landmarks["yokeArm"]; ok {
				bu, _ := lmPoint(*back, "underarm")
				lower := shortPath(flattenPath(back.PathData), bu, point{ya.X, ya.Y})
				var upper []point
				if yoke.ShoulderTip != nil {
					upper = shortPath(flattenPath(yoke.PathData), point{ya.X, ya.Y}, point{yoke.ShoulderTip.X, yoke.ShoulderTip.Y})
				}
				backParts = []armholePart{{back, lower}, {yoke, upper}}
			}
		} else if ba, ok := armholeOf(*back); ok {
			backParts = []armholePart{{back, ba}}
		}
		if okF && len(backParts) > 0 {
			lf = pathLength(fa)
			for _, part := range backParts {
				lb += pathLength(part.path)
			}
			front.addNotch(walk(fa, notchArmholeShare*lf), 1, "front armhole: sleeve's front notch")
			// The back notch, on whichever piece of the back armhole it falls.
			d := notchArmholeShare * lb
			for _, part := range backParts {
				if l := pathLength(part.path); d <= l || part.piece == backParts[len(backParts)-1].piece {
					part.piece.addNotch(walk(part.path, d), 2, "back armhole: sleeve's back notches")
					break
				} else {
					d -= l
				}
			}
		}
	}

	// The sleeve: its notches at the same shares of its cap, so the cap's
	// ease is spread evenly, and its shoulder point where the back armhole's
	// length runs out.
	if sleeve != nil && lf > 0 && lb > 0 {
		bu, okB := lmPoint(*sleeve, "backUnderarm")
		fu, okF := lmPoint(*sleeve, "frontUnderarm")
		if okB && okF {
			cp := capPath(flattenPath(sleeve.PathData), bu, fu)
			c := pathLength(cp)
			r := c / (lf + lb)
			sleeve.addNotch(walk(cp, notchArmholeShare*lb*r), 2, "back notches: match the back armhole")
			sleeve.addNotch(walk(cp, lb*r), 1, "shoulder point: match the shoulder seam")
			sleeve.addNotch(walk(cp, c-notchArmholeShare*lf*r), 1, "front notch: match the front armhole")
		}
	}

	// Centre back of the neckline, where the collar's centre back goes.
	var backNeck float64
	if back != nil && yoke == nil && back.FoldEdge == "left" {
		poly := flattenPath(back.PathData)
		if cb, ok := foldEnd(poly, false); ok {
			back.addNotch(cb, 1, "centre back: match the collar")
			if np, ok := lmPoint(*back, "neckPoint"); ok {
				backNeck = pathLength(shortPath(poly, cb, np))
			}
		}
	}
	if yoke != nil && yoke.FoldEdge == "left" {
		poly := flattenPath(yoke.PathData)
		if cb, ok := foldEnd(poly, false); ok {
			yoke.addNotch(cb, 1, "centre back: match the collar")
			if np, ok := lmPoint(*yoke, "neckPoint"); ok {
				backNeck = pathLength(shortPath(poly, cb, np))
			}
		}
	}

	// The front: centre front on the neckline when the front edge is past it,
	// and the ends of the line a facing folds back along.
	if front != nil {
		poly := flattenPath(front.PathData)
		minX := math.Inf(1)
		for _, q := range poly {
			minX = math.Min(minX, q.x)
		}
		if minX < -0.1 {
			if xs := crossingsAt(poly, 0); len(xs) > 0 {
				front.addNotch(xs[0], 1, "centre front: where the collar ends")
			}
		}
		if fl, ok := front.Landmarks["foldLine"]; ok {
			if xs := crossingsAt(poly, fl.X); len(xs) >= 2 {
				front.addNotch(xs[0], 1, "facing fold")
				front.addNotch(xs[len(xs)-1], 1, "facing fold")
			}
		}
	}

	// The waist on a fitted side seam.
	for _, p := range []*Piece{front, back} {
		if p == nil {
			continue
		}
		if w, ok := p.Landmarks["waistSide"]; ok {
			p.addNotch(point{w.X, w.Y}, 1, "waist")
		}
	}

	// Collars: centre back, and on a collar sewn to the neckline the point
	// that meets the shoulder seam.
	for i := range out {
		p := &out[i]
		n := strings.ToLower(p.Name)
		if !strings.Contains(n, "collar") || strings.Contains(n, "interfacing") || p.NoAllowance || p.FoldEdge != "left" {
			continue
		}
		poly := flattenPath(p.PathData)
		cb, ok := foldEnd(poly, true)
		if !ok {
			continue
		}
		neckSewn := strings.Contains(n, "stand") || strings.Contains(n, "standing")
		if neckSewn {
			p.addNotch(cb, 1, "centre back: match the back neck")
		} else {
			p.addNotch(cb, 1, "centre back: match the collar stand")
		}
		if neckSewn && backNeck > 0 {
			if edge := awayFromFold(poly, cb); len(edge) > 1 && pathLength(edge) > backNeck {
				p.addNotch(walk(edge, backNeck), 1, "shoulder point: match the shoulder seam")
			}
		}
	}
	return out
}

type armholePart struct {
	piece *Piece
	path  []point
}

// armholeOf is a body panel's armhole, from the underarm to the shoulder tip.
func armholeOf(p Piece) ([]point, bool) {
	u, ok := lmPoint(p, "underarm")
	if !ok || p.ShoulderTip == nil {
		return nil, false
	}
	path := shortPath(flattenPath(p.PathData), u, point{p.ShoulderTip.X, p.ShoulderTip.Y})
	return path, len(path) > 1
}

func nearestIndex(poly []point, q point) int {
	best, bd := 0, math.Inf(1)
	for i, p := range poly {
		if d := dist2(p, q); d < bd {
			best, bd = i, d
		}
	}
	return best
}

func pathLength(path []point) float64 {
	l := 0.0
	for i := 1; i < len(path); i++ {
		l += math.Sqrt(dist2(path[i-1], path[i]))
	}
	return l
}

// bothWays is the two ways round a closed outline from a to b.
func bothWays(poly []point, a, b point) (fwd, bwd []point) {
	n := len(poly)
	if n < 2 {
		return nil, nil
	}
	ia, ib := nearestIndex(poly, a), nearestIndex(poly, b)
	for i := ia; ; i = (i + 1) % n {
		fwd = append(fwd, poly[i])
		if i == ib || len(fwd) > n {
			break
		}
	}
	for i := ia; ; i = (i - 1 + n) % n {
		bwd = append(bwd, poly[i])
		if i == ib || len(bwd) > n {
			break
		}
	}
	return fwd, bwd
}

// shortPath is the shorter way round a closed outline from a to b.
func shortPath(poly []point, a, b point) []point {
	fwd, bwd := bothWays(poly, a, b)
	if pathLength(bwd) < pathLength(fwd) {
		return bwd
	}
	return fwd
}

// capPath is the way round a sleeve from one underarm point to the other
// that goes over the cap (through the sleeve's highest point). The shorter
// way is not always the cap: on a wide, short sleeve the way round the hem
// can be shorter, which put the balance notches on the hem.
func capPath(poly []point, a, b point) []point {
	fwd, bwd := bothWays(poly, a, b)
	if minY(bwd) < minY(fwd) {
		return bwd
	}
	return fwd
}

func minY(path []point) float64 {
	m := math.Inf(1)
	for _, p := range path {
		m = math.Min(m, p.y)
	}
	return m
}

// walk is the point d along a path from its start.
func walk(path []point, d float64) point {
	for i := 1; i < len(path); i++ {
		l := math.Sqrt(dist2(path[i-1], path[i]))
		if d <= l && l > 0 {
			t := d / l
			return point{path[i-1].x + (path[i].x-path[i-1].x)*t, path[i-1].y + (path[i].y-path[i-1].y)*t}
		}
		d -= l
	}
	return path[len(path)-1]
}

// foldEnd is a point of the outline on its left (fold) edge: the top one,
// or with bottom set the lowest.
func foldEnd(poly []point, bottom bool) (point, bool) {
	minX := math.Inf(1)
	for _, q := range poly {
		minX = math.Min(minX, q.x)
	}
	var best point
	found := false
	for _, q := range poly {
		if math.Abs(q.x-minX) > 0.05 {
			continue
		}
		if !found || (bottom && q.y > best.y) || (!bottom && q.y < best.y) {
			best, found = q, true
		}
	}
	return best, found
}

// awayFromFold is the outline from a point on the fold, going the way that
// leaves the fold (along the edge sewn to the neckline).
func awayFromFold(poly []point, from point) []point {
	n := len(poly)
	i := nearestIndex(poly, from)
	minX := math.Inf(1)
	for _, q := range poly {
		minX = math.Min(minX, q.x)
	}
	step := 1
	if math.Abs(poly[(i+1)%n].x-minX) < 0.05 {
		step = -1
	}
	path := []point{poly[i]}
	for k, j := 1, i; k < n; k++ {
		j = (j + step + n) % n
		path = append(path, poly[j])
	}
	return path
}

// crossingsAt is where a closed outline crosses the vertical line x, top
// first.
func crossingsAt(poly []point, x float64) []point {
	var out []point
	n := len(poly)
	for i := 0; i < n; i++ {
		a, b := poly[i], poly[(i+1)%n]
		if (a.x-x)*(b.x-x) > 0 || a.x == b.x {
			continue
		}
		t := (x - a.x) / (b.x - a.x)
		out = append(out, point{x, a.y + (b.y-a.y)*t})
	}
	for i := 1; i < len(out); i++ {
		for j := i; j > 0 && out[j].y < out[j-1].y; j-- {
			out[j], out[j-1] = out[j-1], out[j]
		}
	}
	return out
}

// notchLines are a notch's cuts: from the cutting line (the edge's
// allowance d out along its normal n) in, at most 0.6cm and never more than
// 60% of the allowance, so even on a tight curve it stops short of the
// sewing line; a double notch is two cuts 0.6cm apart.
func notchLines(q, n point, d float64, count int) [][4]float64 {
	if d <= 0.05 {
		return nil
	}
	l := math.Min(0.6, 0.6*d)
	t := point{-n.y, n.x}
	offsets := []float64{0}
	if count >= 2 {
		offsets = []float64{-0.3, 0.3}
	}
	var lines [][4]float64
	for _, o := range offsets {
		c := point{q.x + n.x*d + t.x*o, q.y + n.y*d + t.y*o}
		lines = append(lines, [4]float64{round2(c.x), round2(c.y), round2(c.x - n.x*l), round2(c.y - n.y*l)})
	}
	return lines
}

func round2(v float64) float64 { return math.Round(v*100) / 100 }
