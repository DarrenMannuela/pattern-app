package draft

import (
	"fmt"
	"math"
)

// HAND EDITS. A pattern maker can reshape a drafted piece the way Dad
// reshapes paper: move a corner, bend a curve. The draft stays the
// starting point; the edits are kept as moves of its points (in cm), so
// one edit made on size M lands on every size, like changing the master
// and grading it again. They are applied after drafting and before the
// allowances (Finish) and the sewing checks (Summarize), so the cutting
// line, the cutting plan and the checks all see the edited shape.

// PieceEdit is the hand edits to one piece, by name.
type PieceEdit struct {
	Piece string     `json:"piece"`
	Nodes []NodeEdit `json:"nodes"`
}

// NodeEdit moves one point of a piece's outline. I numbers the outline's
// points in order: 0 is where the path starts, then the end of each line or
// curve (a closing curve back onto the start is point 0, not a new point).
// D moves the point, and its curve handles with it; In and Out move its
// incoming and outgoing curve handles further, relative to the point.
type NodeEdit struct {
	I   int         `json:"i"`
	Dx  float64     `json:"dx"`
	Dy  float64     `json:"dy"`
	In  *[2]float64 `json:"in,omitempty"`
	Out *[2]float64 `json:"out,omitempty"`
}

// editNodes is an outline seen as numbered points: anchor k with the
// handles into and out of it. dup is set when the last curve ends back on
// the start, so that endpoint is point 0 rather than a point of its own.
type editNodes struct {
	o   outline
	dup bool
}

func nodesOf(o outline) editNodes {
	n := len(o.segs)
	return editNodes{o: o, dup: n > 0 && o.segs[n-1].curve && dist2(o.segs[n-1].p, o.start) < 1e-4}
}

// count is how many points can be moved.
func (e editNodes) count() int {
	if e.dup {
		return len(e.o.segs)
	}
	return len(e.o.segs) + 1
}

func (e editNodes) anchor(k int) point {
	if k == 0 {
		return e.o.start
	}
	return e.o.segs[k-1].p
}

// move shifts anchor k, the handles on either side of it, and then those
// handles by their own extra moves.
func (e *editNodes) move(k int, d point, in, out point) {
	segs := e.o.segs
	shift := func(p *point, v point) { p.x += v.x; p.y += v.y }
	if k == 0 {
		shift(&e.o.start, d)
		if e.dup {
			last := &segs[len(segs)-1]
			shift(&last.p, d)
			shift(&last.c2, point{d.x + in.x, d.y + in.y})
		}
	} else {
		s := &segs[k-1]
		shift(&s.p, d)
		if s.curve {
			shift(&s.c2, point{d.x + in.x, d.y + in.y})
		}
	}
	// The curve leaving point k.
	if k < len(segs) && segs[k].curve {
		shift(&segs[k].c1, point{d.x + out.x, d.y + out.y})
	}
}

// ApplyEdits returns the pieces with their hand edits applied. A piece an
// edit can't be applied to (a size whose piece is drafted with a different
// number of points, or an edit crossing the fold) is left as drafted, with
// EditSkipped saying why.
func ApplyEdits(ps []Piece, edits []PieceEdit) []Piece {
	if len(edits) == 0 {
		return ps
	}
	out := append([]Piece(nil), ps...)
	for _, ed := range edits {
		if len(ed.Nodes) == 0 {
			continue
		}
		for i := range out {
			if out[i].Name == ed.Piece {
				applyEdit(&out[i], ed)
			}
		}
	}
	return out
}

func applyEdit(p *Piece, ed PieceEdit) {
	// Two copies: o stays as drafted (named points are placed on it), the
	// other is edited.
	o, ok := parseOutline(p.PathData)
	work, _ := parseOutline(p.PathData)
	if !ok {
		p.EditSkipped = "its outline couldn't be read"
		return
	}
	nodes := nodesOf(work)
	n := nodes.count()
	for _, ne := range ed.Nodes {
		if ne.I < 0 || ne.I >= n {
			p.EditSkipped = fmt.Sprintf("drafted with %d points in this size, so the edit doesn't fit", n)
			return
		}
	}
	before := make([]point, n)
	for k := range before {
		before[k] = nodes.anchor(k)
	}
	minX, maxY := math.Inf(1), math.Inf(-1)
	for _, q := range before {
		minX, maxY = math.Min(minX, q.x), math.Max(maxY, q.y)
	}

	moves := make([]point, n)
	for _, ne := range ed.Nodes {
		d := point{ne.Dx, ne.Dy}
		a := before[ne.I]
		// Points on a fold stay on it: they can only slide along it.
		if p.FoldEdge == "left" && math.Abs(a.x-minX) < 0.05 {
			d.x = 0
		}
		if p.FoldEdge == "bottom" && math.Abs(a.y-maxY) < 0.05 {
			d.y = 0
		}
		var in, out point
		if ne.In != nil {
			in = point{ne.In[0], ne.In[1]}
		}
		if ne.Out != nil {
			out = point{ne.Out[0], ne.Out[1]}
		}
		nodes.move(ne.I, d, in, out)
		moves[ne.I] = d
	}
	if p.FoldEdge == "left" {
		for k := 0; k < n; k++ {
			if nodes.anchor(k).x < minX-0.01 {
				p.EditSkipped = "the edit would cross the fold line"
				return // nothing on p has been changed yet
			}
		}
	}

	// Named points follow the outline: one on a point moves with it, one
	// part-way along an edge with the two points at its ends, and one off it
	// (on the whole panel a placket was cut from) with the nearest point.
	moveOf := func(q point) point {
		if d, ok := moveAt(o, before, moves, q); ok {
			return d
		}
		best, bd := point{}, math.Inf(1)
		for k, a := range before {
			if d := dist2(a, q); d < bd {
				best, bd = moves[k], d
			}
		}
		return best
	}
	follow := func(q point) point {
		d := moveOf(q)
		return point{q.x + d.x, q.y + d.y}
	}
	followPoint := func(pt *Point) *Point {
		if pt == nil {
			return nil
		}
		q := follow(point{pt.X, pt.Y})
		return &Point{X: q.x, Y: q.y}
	}
	if len(p.Landmarks) > 0 {
		lm := make(map[string]Point, len(p.Landmarks))
		for k, v := range p.Landmarks {
			q := follow(point{v.X, v.Y})
			lm[k] = Point{X: q.x, Y: q.y}
		}
		p.Landmarks = lm
	}
	p.ShoulderTip, p.Crown, p.Anchor = followPoint(p.ShoulderTip), followPoint(p.Crown), followPoint(p.Anchor)
	// A dart's legs sit on the outline and move with it; its tip, inside the
	// piece, stays where it was drafted.
	if len(p.Darts) > 0 {
		darts := make([][]Point, len(p.Darts))
		for i, dart := range p.Darts {
			darts[i] = make([]Point, len(dart))
			for j, v := range dart {
				q := point{v.X, v.Y}
				if d, ok := moveAt(o, before, moves, q); ok {
					q = point{q.x + d.x, q.y + d.y}
				}
				darts[i][j] = Point{X: q.x, Y: q.y}
			}
		}
		p.Darts = darts
	}

	// The whole panel's outline (before the placket was cut from it) takes
	// the same edit, point by point, so its seams are measured as edited.
	if p.Outline != "" {
		if whole, ok := parseOutline(p.Outline); ok {
			wn := nodesOf(whole)
			ref, _ := parseOutline(p.Outline)
			rn := nodesOf(ref)
			for k := 0; k < rn.count(); k++ {
				wn.move(k, moveOf(rn.anchor(k)), point{}, point{})
			}
			p.Outline = wn.o.path()
		}
	}
	drafted := flattenPath(p.PathData)
	p.PathData = nodes.o.path()
	normalizeEdited(p, drafted)
	p.Edited = true
}

// moveAt is how far a point on the drafted outline moved: an anchor's own
// move, or for a point part-way along an edge, the moves of the edge's two
// ends blended by how far along it sits. ok is false off the outline.
func moveAt(o outline, before, moves []point, q point) (point, bool) {
	for k, a := range before {
		if dist2(a, q) < 0.05*0.05 {
			return moves[k], true
		}
	}
	nodes := nodesOf(o)
	n := nodes.count()
	start := o.start
	for i, s := range o.segs {
		from, to := i, (i+1)%n
		if nodes.dup && i == len(o.segs)-1 {
			to = 0
		}
		// Walk the edge in small steps, as a polyline.
		prev := start
		const steps = 24
		for j := 1; j <= steps; j++ {
			t := float64(j) / steps
			cur := s.p
			if s.curve {
				cur = cubicAt(start, s.c1, s.c2, s.p, t)
			} else {
				cur = point{start.x + (s.p.x-start.x)*t, start.y + (s.p.y-start.y)*t}
			}
			if distToSegment(q, prev, cur) < 0.1 {
				tt := (float64(j-1) + 0.5) / steps
				a, b := moves[from], moves[to]
				return point{a.x + (b.x-a.x)*tt, a.y + (b.y-a.y)*tt}, true
			}
			prev = cur
		}
		start = s.p
	}
	return point{}, false
}

func cubicAt(p0, c1, c2, p1 point, t float64) point {
	u := 1 - t
	return point{
		u*u*u*p0.x + 3*u*u*t*c1.x + 3*u*t*t*c2.x + t*t*t*p1.x,
		u*u*u*p0.y + 3*u*u*t*c1.y + 3*u*t*t*c2.y + t*t*t*p1.y,
	}
}

func distToSegment(q, a, b point) float64 {
	dx, dy := b.x-a.x, b.y-a.y
	l2 := dx*dx + dy*dy
	if l2 == 0 {
		return math.Sqrt(dist2(q, a))
	}
	t := math.Max(0, math.Min(1, ((q.x-a.x)*dx+(q.y-a.y)*dy)/l2))
	return math.Sqrt(dist2(q, point{a.x + t*dx, a.y + t*dy}))
}

// normalizeEdited brings an edited piece back to where its drafted outline
// started (most pieces at the top-left origin; a front drafted with its
// button extension left of 0 keeps it there) when a point was dragged
// further up or left, moving everything named on it too, and measures it
// again.
func normalizeEdited(p *Piece, drafted []point) {
	limX, limY := 0.0, 0.0
	for _, q := range drafted {
		limX, limY = math.Min(limX, q.x), math.Min(limY, q.y)
	}
	poly := flattenPath(p.PathData)
	if len(poly) == 0 {
		return
	}
	minX, minY, maxX, maxY := poly[0].x, poly[0].y, poly[0].x, poly[0].y
	for _, q := range poly {
		minX, minY = math.Min(minX, q.x), math.Min(minY, q.y)
		maxX, maxY = math.Max(maxX, q.x), math.Max(maxY, q.y)
	}
	dx, dy := 0.0, 0.0
	if minX < limX-0.01 && p.FoldEdge != "left" {
		dx = limX - minX
	}
	if minY < limY-0.01 {
		dy = limY - minY
	}
	if dx != 0 || dy != 0 {
		o, _ := parseOutline(p.PathData)
		sh := func(q point) point { return point{q.x + dx, q.y + dy} }
		o.start = sh(o.start)
		for i := range o.segs {
			o.segs[i].p, o.segs[i].c1, o.segs[i].c2 = sh(o.segs[i].p), sh(o.segs[i].c1), sh(o.segs[i].c2)
		}
		p.PathData = o.path()
		if p.Outline != "" {
			if whole, ok := parseOutline(p.Outline); ok {
				whole.start = sh(whole.start)
				for i := range whole.segs {
					whole.segs[i].p, whole.segs[i].c1, whole.segs[i].c2 = sh(whole.segs[i].p), sh(whole.segs[i].c1), sh(whole.segs[i].c2)
				}
				p.Outline = whole.path()
			}
		}
		shP := func(v Point) Point { return Point{X: v.X + dx, Y: v.Y + dy} }
		for k, v := range p.Landmarks {
			p.Landmarks[k] = shP(v)
		}
		for _, pt := range []*Point{p.ShoulderTip, p.Crown} {
			if pt != nil {
				*pt = shP(*pt)
			}
		}
		for i := range p.Darts {
			for j := range p.Darts[i] {
				p.Darts[i][j] = shP(p.Darts[i][j])
			}
		}
		minX, maxX, minY, maxY = minX+dx, maxX+dx, minY+dy, maxY+dy
	}
	p.Width, p.Height = round1(maxX), round1(maxY)
}
