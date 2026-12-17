package draft

import (
	"math"
	"strings"
)

// necklineLengths measures the half neckline a collar is sewn to, from the
// drafted pieces: centre back to the shoulder on the back (or the yoke), then
// on along the front's neck to centre front (cf) and to the front edge (edge;
// the same as cf on a front cut on the fold). ok is false when the pieces
// don't carry what it needs (a back not on the fold, no neck points).
func necklineLengths(front, top Piece) (cf, edge float64, ok bool) {
	if top.FoldEdge != "left" {
		return 0, 0, false
	}
	bpoly := flattenPath(top.PathData)
	cb, okCB := foldEnd(bpoly, false)
	bnp, okB := lmPoint(top, "neckPoint")
	fnp, okF := lmPoint(front, "neckPoint")
	if !okCB || !okB || !okF {
		return 0, 0, false
	}
	back := pathLength(shortPath(bpoly, cb, bnp))
	fpoly := flattenPath(front.PathData)
	edgeTop, ok := foldEnd(fpoly, false) // centre front's top, or the front edge's
	if !ok {
		return 0, 0, false
	}
	path := shortPath(fpoly, fnp, edgeTop)
	toEdge := pathLength(path) - dartIntake(front, path)
	toCF := toEdge
	run := 0.0
	for i := 1; i < len(path); i++ {
		a, b := path[i-1], path[i]
		l := math.Sqrt(dist2(a, b))
		if a.x > 0 && b.x <= 0 {
			toCF = run + l*a.x/(a.x-b.x) - dartIntake(front, path[:i+1])
			break
		}
		run += l
	}
	return back + toCF, back + toEdge, true
}

// dartIntake is how much of a path is taken up by darts that open in it (a
// bust dart pivoted to the neckline): sewn, the dart closes, and its legs
// are not part of the seam.
func dartIntake(p Piece, path []point) float64 {
	on := func(q Point) bool {
		for _, v := range path {
			if dist2(v, point{q.X, q.Y}) < 0.15*0.15 {
				return true
			}
		}
		return false
	}
	total := 0.0
	for _, d := range p.Darts {
		if len(d) != 3 || !on(d[0]) || !on(d[2]) {
			continue
		}
		if on(d[1]) { // the outline runs in to the tip and out again
			total += distance(point{d[0].X, d[0].Y}, point{d[1].X, d[1].Y}) + distance(point{d[1].X, d[1].Y}, point{d[2].X, d[2].Y})
		} else {
			total += distance(point{d[0].X, d[0].Y}, point{d[2].X, d[2].Y})
		}
	}
	return total
}

// collarTarget is how long a band collar's half neck edge should be. A
// standing (mandarin) collar meets at centre front. A collar stand under a
// turn-down leaf buttons, so it runs on over the button extension (lidah) to
// the front edge (Armstrong: stand = neckline + extension). A front edge
// further out than a lidah is a folded facing, not a lap: the stand stops at
// centre front there.
func collarTarget(name string, cf, edge float64) float64 {
	if name == "Collar stand" && edge-cf > 0.05 && edge-cf <= buttonExtension+0.1 {
		return edge
	}
	return cf
}

// fitCollarsToNeckline stretches or shrinks a shirt's collar pieces along
// their length so the collar's neck edge is exactly as long as the neckline
// it is sewn to. The collar shapes are drafted from reference sheets scaled
// by the neck size, which left the neck edge 0.4-3.6 cm per half longer than
// the neckline. Every collar piece (stand, leaf, interfacing) gets the same
// factor, so they keep fitting each other as drafted.
func fitCollarsToNeckline(ps []Piece) []Piece {
	byName := func(names ...string) *Piece {
		for _, n := range names {
			for i := range ps {
				if ps[i].Name == n {
					return &ps[i]
				}
			}
		}
		return nil
	}
	front := byName("Shirt front", "Bodice front")
	top := byName("Yoke")
	if top == nil {
		top = byName("Shirt back", "Bodice back")
	}
	band := byName("Standing collar", "Collar stand")
	if front == nil || top == nil || band == nil {
		return ps
	}
	cf, edge, ok := necklineLengths(*front, *top)
	if !ok {
		return ps
	}
	target := collarTarget(band.Name, cf, edge)
	have, ok := collarNeckEdge(*band)
	if !ok || target <= 0 || math.Abs(have-target) < 0.05 {
		return ps
	}
	// The drafted collars are within a few cm of their necklines. Much
	// further out, the neckline was mismeasured: leave the collar as drafted
	// (the summary's "Collar fits the neckline" check will say so).
	if r := target / have; r < 0.75 || r > 1.25 {
		return ps
	}
	// The neck edge's length grows with the stretch, not quite in
	// proportion (its front end also rises), so search for the factor.
	o, ok := parseOutline(band.PathData)
	if !ok {
		return ps
	}
	lo, hi := 0.5, 1.5
	for i := 0; i < 40; i++ {
		f := (lo + hi) / 2
		got, ok := collarNeckEdge(Piece{PathData: stretchX(o, f).path()})
		if !ok {
			return ps
		}
		if got > target {
			hi = f
		} else {
			lo = f
		}
	}
	f := (lo + hi) / 2
	for i := range ps {
		p := &ps[i]
		if p.FoldEdge != "left" || !strings.Contains(strings.ToLower(p.Name), "collar") || strings.HasPrefix(p.Name, "Polo") {
			continue
		}
		po, ok := parseOutline(p.PathData)
		if !ok {
			continue
		}
		p.PathData = stretchX(po, f).path()
		p.Width = round1(p.Width * f)
		for k, v := range p.Landmarks {
			p.Landmarks[k] = Point{X: round1(v.X * f), Y: v.Y}
		}
	}
	return ps
}

// stretchX scales an outline along x (centre back at x = 0 stays put).
func stretchX(o outline, f float64) outline {
	sx := func(p point) point { return point{p.x * f, p.y} }
	out := outline{start: sx(o.start), segs: make([]seg, len(o.segs))}
	for i, s := range o.segs {
		out.segs[i] = seg{curve: s.curve, c1: sx(s.c1), c2: sx(s.c2), p: sx(s.p)}
	}
	return out
}
