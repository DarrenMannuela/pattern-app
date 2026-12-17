// Pattern pieces as a DXF-AAMA file: the pattern-exchange DXF that garment
// CAD systems (Gerber, Lectra, Optitex, Richpeace, Boke, Seamly2D) open as
// pattern pieces, and that plotter and marker services take.
//
// What goes where follows AAMA/ASTM D6673 as Seamly2D writes it
// (src/libs/vdxf/vdxfengine.cpp): one BLOCK per piece, each placed once by an
// INSERT, with numbered layers:
//   1  cutting line (closed polyline) and the piece's text
//   4  notches: a short line from the cutting line in, one per cut
//   6  mirror line: the fold edge of a piece cut on the fold
//   7  grainline
//   8  internal lines (darts)
//   14 sewing line
// DXF R12 (AC1009) in millimetres, the version every importer reads.
// The pieces are the same templates the 1:1 PDF draws (cutouts.js), so the
// PDF and the DXF always agree.

import { pieceTemplate } from "./cutouts.js";

const MM = 10; // the templates are in cm
const TEXT_MM = 8; // text height
const GAP_MM = 50; // between pieces in the overview

const LAYERS = [
  ["0", 7],
  ["1", 7], // cut line, piece text
  ["4", 1], // notches (red)
  ["6", 5], // mirror / fold (blue)
  ["7", 3], // grainline (green)
  ["8", 6], // internal lines (magenta)
  ["14", 4], // sew line (cyan)
];

const num = (v) => (Math.round(v * 1000) / 1000).toString();

// DXF R12 text is single-byte: keep it plain ASCII.
const ascii = (s) => String(s).replace(/[·•]/g, "-").replace(/[–—]/g, "-").replace(/[^\x20-\x7e]/g, "");

/**
 * Builds the DXF text.
 * sizes: [{ label, pieces }] (finished pieces, as the pattern sheet has them).
 * Returns { text, pieces } (pieces: how many blocks were written).
 */
export function buildAamaDxf({ title, orderRef, sizes, date = new Date() }) {
  const out = [];
  const pair = (code, value) => out.push(String(code), String(value));

  const blocks = [];
  const usedNames = new Set();
  for (const s of sizes) {
    for (const p of s.pieces) {
      if (!p.pathData) continue;
      const t = pieceTemplate(p, s.label, orderRef);
      if (!t.cut.length || !t.cut[0].points.length) continue;
      let name = ascii(`${s.label}_${p.name}`).replace(/[^A-Za-z0-9_-]+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "") || "piece";
      let unique = name;
      for (let i = 2; usedNames.has(unique.toLowerCase()); i++) unique = `${name}_${i}`;
      usedNames.add(unique.toLowerCase());
      blocks.push({ name: unique, piece: p, size: s.label, t });
    }
  }

  // Each piece in its own coordinates: millimetres, y up, the piece's box
  // starting at the origin.
  const local = (t) => ([x, y]) => [(x - t.minX) * MM, (t.minY + t.height - y) * MM];

  // The overview: one row of pieces per size, rows going down the page.
  let rowY = 0;
  const placed = [];
  for (const size of sizes.map((s) => s.label)) {
    const row = blocks.filter((b) => b.size === size);
    if (!row.length) continue;
    const h = Math.max(...row.map((b) => b.t.height * MM));
    let x = 0;
    for (const b of row) {
      placed.push({ ...b, x, y: rowY - h });
      x += b.t.width * MM + GAP_MM;
    }
    rowY -= h + GAP_MM * 2;
  }
  const maxX = Math.max(1, ...placed.map((b) => b.x + b.t.width * MM));
  const minY = Math.min(0, ...placed.map((b) => b.y));
  const styleText = [
    `Style Name: ${title}`,
    `Creation Date: ${date.toISOString().slice(0, 10)}`,
    "Author: Konveksi Studio",
    `Sample Size: ${sizes[0]?.label ?? ""}`,
    "Grading Rule Table: none (each size is its own set of pieces)",
    "Version: 1",
    "Units: METRIC",
  ];
  const topY = (styleText.length + 1) * TEXT_MM * 1.6;

  // HEADER
  pair(0, "SECTION"); pair(2, "HEADER");
  pair(9, "$ACADVER"); pair(1, "AC1009");
  pair(9, "$INSUNITS"); pair(70, 4); // millimetres
  pair(9, "$MEASUREMENT"); pair(70, 1); // metric
  pair(9, "$CLAYER"); pair(8, "1");
  pair(9, "$EXTMIN"); pair(10, 0); pair(20, num(minY)); pair(30, 0);
  pair(9, "$EXTMAX"); pair(10, num(maxX)); pair(20, num(topY)); pair(30, 0);
  pair(0, "ENDSEC");

  // TABLES: line type, layers, text style.
  pair(0, "SECTION"); pair(2, "TABLES");
  pair(0, "TABLE"); pair(2, "LTYPE"); pair(70, 1);
  pair(0, "LTYPE"); pair(2, "CONTINUOUS"); pair(70, 0); pair(3, "Solid line"); pair(72, 65); pair(73, 0); pair(40, 0);
  pair(0, "ENDTAB");
  pair(0, "TABLE"); pair(2, "LAYER"); pair(70, LAYERS.length);
  for (const [name, colour] of LAYERS) {
    pair(0, "LAYER"); pair(2, name); pair(70, 0); pair(62, colour); pair(6, "CONTINUOUS");
  }
  pair(0, "ENDTAB");
  pair(0, "TABLE"); pair(2, "STYLE"); pair(70, 1);
  pair(0, "STYLE"); pair(2, "STANDARD"); pair(70, 0); pair(40, 0); pair(41, 1); pair(50, 0); pair(71, 0); pair(42, TEXT_MM); pair(3, "txt"); pair(4, "");
  pair(0, "ENDTAB");
  pair(0, "ENDSEC");

  const polyline = (layer, pts, closed) => {
    if (pts.length < 2) return;
    // A closed polyline doesn't repeat its first point.
    const last = pts[pts.length - 1], first = pts[0];
    const ring = closed && Math.hypot(last[0] - first[0], last[1] - first[1]) < 1e-6 ? pts.slice(0, -1) : pts;
    pair(0, "POLYLINE"); pair(8, layer); pair(66, 1); pair(10, 0); pair(20, 0); pair(30, 0); pair(70, closed ? 1 : 0);
    for (const [x, y] of ring) {
      pair(0, "VERTEX"); pair(8, layer); pair(10, num(x)); pair(20, num(y)); pair(30, 0);
    }
    pair(0, "SEQEND"); pair(8, layer);
  };
  const line = (layer, a, b) => {
    pair(0, "LINE"); pair(8, layer);
    pair(10, num(a[0])); pair(20, num(a[1])); pair(30, 0);
    pair(11, num(b[0])); pair(21, num(b[1])); pair(31, 0);
  };
  const text = (layer, [x, y], s) => {
    pair(0, "TEXT"); pair(8, layer); pair(10, num(x)); pair(20, num(y)); pair(30, 0); pair(40, TEXT_MM); pair(1, ascii(s));
  };

  // BLOCKS: one per piece.
  pair(0, "SECTION"); pair(2, "BLOCKS");
  for (const { name, piece, size, t } of blocks) {
    const L = local(t);
    pair(0, "BLOCK"); pair(8, "1"); pair(2, name); pair(70, 0); pair(10, 0); pair(20, 0); pair(30, 0); pair(3, name);

    // Cutting line: the outline (the first closed sub-path).
    polyline("1", t.cut[0].points.map(L), true);
    for (const s of t.sew) polyline("14", s.points.map(L), !!s.closed);
    for (const d of t.darts) polyline("8", d.map(L), false);
    for (const [a, b] of t.notchCuts || []) line("4", L(a), L(b));
    if (t.grain) line("7", L(t.grain[0]), L(t.grain[1]));
    if (t.onFold) {
      // The fold edge, the whole length the outline runs along it.
      const ys = t.cut[0].points.filter(([x]) => Math.abs(x) < 0.05).map(([, y]) => y);
      if (ys.length >= 2) line("6", L([0, Math.min(...ys)]), L([0, Math.max(...ys)]));
    }

    const qty = Math.max(1, piece.qty || 1);
    // A piece drafted as a half on the fold is cut as qty/2 folded pieces
    // (cutLabel); the mirror line tells the CAD system to unfold it.
    const quantity = t.onFold && qty % 2 === 0 ? qty / 2 : qty;
    const notes = [
      `Piece Name: ${piece.name}`,
      `Size: ${size}`,
      `Quantity: ${quantity}`,
      `Material: ${piece.fabric === "contrast" ? "Contrast fabric" : "Main fabric"}`,
      `Annotation: ${t.onFold ? "Place on fold (mirror line). " : ""}${piece.cutPathData ? "Seam allowance included" : "No seam allowance"}${orderRef ? `. ${orderRef}` : ""}`,
    ];
    const [cx, cy] = L(t.centre);
    notes.forEach((s, i) => text("1", [cx - TEXT_MM * 6, cy + (notes.length / 2 - i) * TEXT_MM * 1.6], s));
    pair(0, "ENDBLK"); pair(8, "1");
  }
  pair(0, "ENDSEC");

  // ENTITIES: the style's text, then every piece placed once.
  pair(0, "SECTION"); pair(2, "ENTITIES");
  styleText.forEach((s, i) => text("1", [0, topY - (i + 1) * TEXT_MM * 1.6], s));
  for (const b of placed) {
    pair(0, "INSERT"); pair(8, "1"); pair(2, b.name); pair(10, num(b.x)); pair(20, num(b.y)); pair(30, 0);
  }
  pair(0, "ENDSEC");
  pair(0, "EOF");

  // DXF wants CRLF line ends.
  return { text: out.join("\r\n") + "\r\n", pieces: blocks.length };
}
