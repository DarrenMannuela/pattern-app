// A drafted piece's outline as numbered points, for editing it by hand.
// The numbering matches the backend's (draft/edits.go): point 0 is where
// the path starts, then the end of each line or curve; a closing curve back
// onto the start is point 0 again, not a point of its own. A hand edit
// moves a point (and its curve handles with it), and can move each handle
// further on its own, all in cm.

const near = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < 1e-4;

/** Parses absolute M/L/C/Z path data into { start, segs: [{ curve, c1, c2, p }] }. */
export function parseOutline(d) {
  const toks = String(d || "").replace(/([MLCZ])/g, " $1 ").replace(/,/g, " ").trim().split(/\s+/);
  let i = 0;
  const num = () => Number(toks[i++]);
  const pt = () => ({ x: num(), y: num() });
  let start = null;
  const segs = [];
  while (i < toks.length) {
    const cmd = toks[i++];
    if (cmd === "M") start = pt();
    else if (cmd === "L") segs.push({ curve: false, p: pt() });
    else if (cmd === "C") {
      const c1 = pt();
      const c2 = pt();
      segs.push({ curve: true, c1, c2, p: pt() });
    }
  }
  if (!start) return null;
  // A closing line back onto the start is drawn by Z.
  const last = segs[segs.length - 1];
  if (last && !last.curve && near(last.p, start)) segs.pop();
  return segs.length >= 2 ? { start, segs } : null;
}

const r1 = (v) => Math.round(v * 10) / 10;
const f = (p) => `${r1(p.x)},${r1(p.y)}`;

/** Writes an outline back as closed path data, to the millimetre. */
export function outlinePath(o) {
  let d = `M${f(o.start)}`;
  for (const s of o.segs) d += s.curve ? ` C${f(s.c1)} ${f(s.c2)} ${f(s.p)}` : ` L${f(s.p)}`;
  return `${d} Z`;
}

const closesOnStart = (o) => {
  const last = o.segs[o.segs.length - 1];
  return Boolean(last?.curve && near(last.p, o.start));
};

/** How many points of the outline can be moved. */
export function nodeCount(o) {
  return closesOnStart(o) ? o.segs.length : o.segs.length + 1;
}

export function anchorOf(o, k) {
  return k === 0 ? o.start : o.segs[k - 1].p;
}

/** The curve handles into and out of point k (null where that side is a straight line). */
export function handlesOf(o, k) {
  const n = o.segs.length;
  let inH = null;
  if (k === 0) {
    if (closesOnStart(o)) inH = o.segs[n - 1].c2;
  } else if (o.segs[k - 1].curve) {
    inH = o.segs[k - 1].c2;
  }
  const outH = k < n && o.segs[k].curve ? o.segs[k].c1 : null;
  return { in: inH, out: outH };
}

const cloneOutline = (o) => ({
  start: { ...o.start },
  segs: o.segs.map((s) => (s.curve ? { curve: true, c1: { ...s.c1 }, c2: { ...s.c2 }, p: { ...s.p } } : { curve: false, p: { ...s.p } })),
});

/** The points that sit on a piece's fold, which may only slide along it. */
export function foldNodes(o, foldEdge) {
  const n = nodeCount(o);
  const pts = Array.from({ length: n }, (_, k) => anchorOf(o, k));
  const out = new Set();
  if (foldEdge === "left") {
    const minX = Math.min(...pts.map((p) => p.x));
    pts.forEach((p, k) => Math.abs(p.x - minX) < 0.05 && out.add(k));
  } else if (foldEdge === "bottom") {
    const maxY = Math.max(...pts.map((p) => p.y));
    pts.forEach((p, k) => Math.abs(p.y - maxY) < 0.05 && out.add(k));
  }
  return out;
}

/**
 * Applies hand edits ([{ i, dx, dy, in: [x,y]?, out: [x,y]? }]) to an
 * outline, keeping points on the fold on it. Returns a new outline, or null
 * when an edit doesn't fit (this size is drafted with fewer points).
 */
export function applyNodeEdits(o, edits, foldEdge = "") {
  if (!o) return null;
  const n = nodeCount(o);
  if ((edits || []).some((e) => e.i < 0 || e.i >= n)) return null;
  const fold = foldNodes(o, foldEdge);
  const out = cloneOutline(o);
  const dup = closesOnStart(o);
  const add = (p, x, y) => {
    p.x += x;
    p.y += y;
  };
  for (const e of edits || []) {
    let dx = e.dx || 0;
    let dy = e.dy || 0;
    if (fold.has(e.i)) {
      if (foldEdge === "left") dx = 0;
      else dy = 0;
    }
    const inX = dx + (e.in?.[0] || 0);
    const inY = dy + (e.in?.[1] || 0);
    const outX = dx + (e.out?.[0] || 0);
    const outY = dy + (e.out?.[1] || 0);
    const segs = out.segs;
    if (e.i === 0) {
      add(out.start, dx, dy);
      if (dup) {
        const last = segs[segs.length - 1];
        add(last.p, dx, dy);
        add(last.c2, inX, inY);
      }
    } else {
      const s = segs[e.i - 1];
      add(s.p, dx, dy);
      if (s.curve) add(s.c2, inX, inY);
    }
    if (e.i < segs.length && segs[e.i].curve) add(segs[e.i].c1, outX, outY);
  }
  return out;
}

const tiny = (v) => Math.abs(v) < 0.005;
const pairOrNull = (v) => (v && !(tiny(v[0]) && tiny(v[1])) ? [r1(v[0]), r1(v[1])] : null);

/** The edits in a map { [i]: { dx, dy, in, out } } as the backend's list, without no-op entries. */
export function editsList(map) {
  return Object.entries(map || {})
    .map(([i, e]) => {
      const node = { i: Number(i), dx: r1(e.dx || 0), dy: r1(e.dy || 0) };
      const inH = pairOrNull(e.in);
      const outH = pairOrNull(e.out);
      if (inH) node.in = inH;
      if (outH) node.out = outH;
      return node;
    })
    .filter((e) => !tiny(e.dx) || !tiny(e.dy) || e.in || e.out)
    .sort((a, b) => a.i - b.i);
}

/** The opposite of editsList: a list back into an index map. */
export function editsMap(list) {
  const map = {};
  for (const e of list || []) map[e.i] = { dx: e.dx || 0, dy: e.dy || 0, in: e.in || null, out: e.out || null };
  return map;
}
