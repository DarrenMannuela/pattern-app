import { describe, expect, it } from "vitest";
import { buildAamaDxf } from "../dxfAama.js";

// Reads DXF text back as [code, value] pairs.
function pairs(text) {
  const lines = text.split("\r\n");
  if (lines[lines.length - 1] === "") lines.pop();
  expect(lines.length % 2).toBe(0);
  const out = [];
  for (let i = 0; i < lines.length; i += 2) out.push([Number(lines[i]), lines[i + 1]]);
  return out;
}

// The entities of one block, each as { type, layer, points, closed, text }.
function blockEntities(ps, name) {
  const start = ps.findIndex(([c, v], i) => c === 0 && v === "BLOCK" && ps.slice(i, i + 4).some(([cc, vv]) => cc === 2 && vv === name));
  expect(start).toBeGreaterThan(-1);
  const ents = [];
  let cur = null;
  for (let i = start + 1; i < ps.length; i++) {
    const [c, v] = ps[i];
    if (c === 0 && v === "ENDBLK") break;
    if (c === 0) {
      if (v === "VERTEX") { cur.vertex = true; continue; }
      if (v === "SEQEND") { cur.vertex = false; continue; }
      cur = { type: v, points: [], xs: [], ys: [] };
      ents.push(cur);
      continue;
    }
    if (!cur) continue; // the block's own header fields
    if (c === 8 && !cur.vertex) cur.layer = v;
    if (c === 70 && cur.type === "POLYLINE" && !cur.vertex) cur.closed = Number(v) & 1;
    if (c === 1) cur.text = v;
    if ((c === 10 || c === 11) && (cur.type !== "POLYLINE" || cur.vertex)) cur.xs.push(Number(v));
    if ((c === 20 || c === 21) && (cur.type !== "POLYLINE" || cur.vertex)) cur.ys.push(Number(v));
  }
  for (const e of ents) e.points = e.xs.map((x, i) => [x, e.ys[i]]);
  return ents;
}

// A back drafted as a half on the fold (x = 0), with 1cm allowance round the
// other three sides, a notch and a grainline; and a whole collar.
const back = {
  name: "Shirt back",
  pathData: "M0 0 L25 0 L25 60 L0 60 Z",
  cutPathData: "M0 -1 L26 -1 L26 61 L0 61 Z",
  cutOffset: { x: 0, y: 1 },
  width: 25, height: 60, cutWidth: 26, cutHeight: 62,
  foldEdge: "left", qty: 2,
  notches: [{ x: 25, y: 20, count: 1, lines: [[26, 20, 25.4, 20]] }],
  grainline: [12, 10, 12, 50],
};
const collar = {
  name: "Standing collar", pathData: "M0 0 L20 0 L20 4 L0 4 Z", cutPathData: "M0 0 L42 0 L42 5 L0 5 Z",
  width: 20, height: 4, cutWidth: 42, cutHeight: 5, cutFull: true, foldEdge: "left", qty: 2, fabric: "contrast",
};

describe("buildAamaDxf", () => {
  const { text, pieces } = buildAamaDxf({ title: "Uniform test", orderRef: "Order 7", sizes: [{ label: "M", pieces: [back, collar] }, { label: "L", pieces: [back] }], date: new Date("2026-12-17") });
  const ps = pairs(text);

  it("is an R12 DXF in millimetres with balanced sections", () => {
    expect(ps[0]).toEqual([0, "SECTION"]);
    expect(ps[ps.length - 1]).toEqual([0, "EOF"]);
    const v = ps.findIndex(([c, val]) => c === 9 && val === "$ACADVER");
    expect(ps[v + 1]).toEqual([1, "AC1009"]);
    const u = ps.findIndex(([c, val]) => c === 9 && val === "$INSUNITS");
    expect(ps[u + 1]).toEqual([70, "4"]);
    const count = (val) => ps.filter(([c, x]) => c === 0 && x === val).length;
    expect(count("SECTION")).toBe(count("ENDSEC"));
    expect(count("BLOCK")).toBe(count("ENDBLK"));
    expect(count("POLYLINE")).toBe(count("SEQEND"));
    expect(count("BLOCK")).toBe(3);
    expect(count("INSERT")).toBe(3);
    expect(pieces).toBe(3);
  });

  it("puts each part of a piece on its AAMA layer, at real size", () => {
    const ents = blockEntities(ps, "M_Shirt_back");
    const cut = ents.find((e) => e.type === "POLYLINE" && e.layer === "1");
    expect(cut.closed).toBe(1);
    const xs = cut.points.map((p) => p[0]), ys = cut.points.map((p) => p[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(260, 6); // 26 cm
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(620, 6);
    expect(cut.points).toHaveLength(4); // closed: the first point isn't repeated

    const sew = ents.find((e) => e.type === "POLYLINE" && e.layer === "14");
    expect(Math.max(...sew.points.map((p) => p[0])) - Math.min(...sew.points.map((p) => p[0]))).toBeCloseTo(250, 6);

    // The notch runs from the cutting line 6mm in, at the same height.
    const notch = ents.find((e) => e.type === "LINE" && e.layer === "4");
    expect(notch.points[0][0]).toBeCloseTo(260, 6);
    expect(notch.points[1][0]).toBeCloseTo(254, 6);
    expect(notch.points[0][1]).toBeCloseTo(notch.points[1][1], 6);

    const grain = ents.find((e) => e.type === "LINE" && e.layer === "7");
    expect(Math.abs(grain.points[0][1] - grain.points[1][1])).toBeCloseTo(400, 6);

    // On the fold: a mirror line down the whole fold edge.
    const mirror = ents.find((e) => e.type === "LINE" && e.layer === "6");
    expect(mirror.points[0][0]).toBeCloseTo(0, 6);
    expect(Math.abs(mirror.points[0][1] - mirror.points[1][1])).toBeCloseTo(620, 6);

    const texts = ents.filter((e) => e.type === "TEXT").map((e) => e.text);
    expect(texts).toContain("Piece Name: Shirt back");
    expect(texts).toContain("Size: M");
    expect(texts).toContain("Quantity: 1"); // two halves: one piece cut on the fold
    expect(texts).toContain("Material: Main fabric");
  });

  it("writes a whole piece whole, without a mirror line", () => {
    const ents = blockEntities(ps, "M_Standing_collar");
    expect(ents.some((e) => e.layer === "6")).toBe(false);
    const cut = ents.find((e) => e.type === "POLYLINE" && e.layer === "1");
    expect(Math.max(...cut.points.map((p) => p[0]))).toBeCloseTo(420, 6);
    const texts = ents.filter((e) => e.type === "TEXT").map((e) => e.text);
    expect(texts).toContain("Quantity: 2");
    expect(texts).toContain("Material: Contrast fabric");
  });

  it("names every size's pieces apart and states the style once", () => {
    const names = ps.filter(([c], i) => c === 2 && ps[i - 1]?.[1] !== "ENTITIES" && ps.slice(Math.max(0, i - 3), i).some(([cc, v]) => cc === 0 && v === "BLOCK")).map(([, v]) => v);
    expect(names).toEqual(["M_Shirt_back", "M_Standing_collar", "L_Shirt_back"]);
    expect(text).toContain("Units: METRIC");
    expect(text).toContain("Style Name: Uniform test");
    expect([...text].some((ch) => ch.charCodeAt(0) > 126)).toBe(false); // plain ASCII
  });
});
