import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import PatternSummary from "./PatternSummary.jsx";
import { anchorOf, applyNodeEdits, editsList, editsMap, foldNodes, handlesOf, nodeCount, outlinePath, parseOutline } from "../lib/pathNodes.js";
import { requestFromOptions, variantLabel } from "../lib/revisionRequest.js";

// Reshape one drafted piece by hand, the way Dad reshapes paper: drag a
// point, bend a curve, or type an exact move. The draft stays underneath;
// the edit is kept as moves of its points and applied to every size, and
// the sewing checks are run again on every change. Saving makes a new
// revision, so the one it started from is still there.

const snap = (v) => Math.round(v * 10) / 10;
const same = (a, b) => JSON.stringify(editsList(a)) === JSON.stringify(editsList(b));

function boundsOf(o, extra = []) {
  const pts = [o.start, ...o.segs.flatMap((s) => (s.curve ? [s.c1, s.c2, s.p] : [s.p])), ...extra];
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

export default function PieceEditor({ orderId, mockup, pieceName, sizeOrder, initialSize, onClose, onSaved }) {
  const options = mockup.options || {};
  const otherEdits = useMemo(() => (options.edits || []).filter((e) => e.piece !== pieceName), [options.edits, pieceName]);
  const startMap = useMemo(() => editsMap((options.edits || []).find((e) => e.piece === pieceName)?.nodes), [options.edits, pieceName]);

  const [edits, setEdits] = useState(startMap);
  const [history, setHistory] = useState([]);
  const [size, setSize] = useState(initialSize);
  const [base, setBase] = useState(null); // drafted without this piece's edits
  const [live, setLive] = useState(null); // drafted with every edit: the cutting line and the checks
  const [sel, setSel] = useState(null); // { k, part: "anchor" | "in" | "out" }
  const [note, setNote] = useState(`Hand-edited: ${pieceName}`);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [askClose, setAskClose] = useState(false);
  const svgRef = useRef(null);
  const drag = useRef(null);

  const requestWith = (pieceEdits) => ({ ...requestFromOptions(options), sizes: mockup.sizes, edits: pieceEdits });
  const allEdits = useMemo(() => {
    const nodes = editsList(edits);
    return nodes.length ? [...otherEdits, { piece: pieceName, nodes }] : otherEdits;
  }, [edits, otherEdits, pieceName]);
  const dirty = !same(edits, startMap);

  useEffect(() => {
    api.previewPieces(orderId, requestWith(otherEdits)).then(setBase).catch((e) => setError(e.message));
    // The draft underneath only changes with the revision.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, mockup.version, pieceName]);

  const reqId = useRef(0);
  useEffect(() => {
    const id = ++reqId.current;
    const t = setTimeout(() => {
      api
        .previewPieces(orderId, requestWith(allEdits))
        .then((res) => id === reqId.current && setLive(res))
        .catch((e) => id === reqId.current && setError(e.message));
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allEdits, orderId]);

  const basePiece = base?.pieces?.[size]?.find((p) => p.name === pieceName) || null;
  const baseOutline = useMemo(() => (basePiece ? parseOutline(basePiece.pathData) : null), [basePiece]);
  const fold = useMemo(() => (baseOutline ? foldNodes(baseOutline, basePiece.foldEdge) : new Set()), [baseOutline, basePiece]);
  const edited = useMemo(() => (baseOutline ? applyNodeEdits(baseOutline, editsList(edits), basePiece.foldEdge) : null), [baseOutline, edits, basePiece]);
  const fits = Boolean(edited);
  const shown = edited || baseOutline;

  // The backend's edited piece, for its cutting line: it may have moved the
  // piece back to the top-left, so line it up on point 0.
  const livePiece = live?.pieces?.[size]?.find((p) => p.name === pieceName) || null;
  const cutShift = useMemo(() => {
    if (!livePiece?.cutPathData || !shown) return null;
    const lo = parseOutline(livePiece.pathData);
    if (!lo) return null;
    const off = livePiece.cutOffset || { x: 0, y: 0 };
    return { x: shown.start.x - lo.start.x - off.x, y: shown.start.y - lo.start.y - off.y };
  }, [livePiece, shown]);

  function change(next) {
    setHistory((h) => [...h.slice(-99), edits]);
    setEdits(next);
  }
  function undo() {
    setHistory((h) => {
      if (!h.length) return h;
      setEdits(h[h.length - 1]);
      return h.slice(0, -1);
    });
  }

  // Where point k of the draft sits, and its handles, after this size's edit.
  const baseAnchor = (k) => anchorOf(baseOutline, k);
  function setAnchor(k, pos, map = edits) {
    const a = baseAnchor(k);
    const e = map[k] || { dx: 0, dy: 0, in: null, out: null };
    let dx = snap(pos.x - a.x);
    let dy = snap(pos.y - a.y);
    if (fold.has(k)) {
      if (basePiece.foldEdge === "left") dx = 0;
      else dy = 0;
    }
    return { ...map, [k]: { ...e, dx, dy } };
  }
  function setHandle(k, side, pos, map = edits) {
    const h = handlesOf(baseOutline, k)[side];
    if (!h) return map;
    const e = map[k] || { dx: 0, dy: 0, in: null, out: null };
    return { ...map, [k]: { ...e, [side]: [snap(pos.x - h.x - e.dx), snap(pos.y - h.y - e.dy)] } };
  }

  function toCm(evt) {
    const svg = svgRef.current;
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX;
    pt.y = evt.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: p.x, y: p.y };
  }
  function startDrag(evt, k, part) {
    evt.preventDefault();
    evt.stopPropagation();
    evt.currentTarget.setPointerCapture?.(evt.pointerId);
    setSel({ k, part });
    drag.current = { k, part, before: edits };
  }
  function onMove(evt) {
    const d = drag.current;
    if (!d) return;
    const pos = toCm(evt);
    setEdits(d.part === "anchor" ? setAnchor(d.k, pos, edits) : setHandle(d.k, d.part, pos, edits));
  }
  function endDrag() {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    if (!same(d.before, edits)) setHistory((h) => [...h.slice(-99), d.before]);
  }

  // Arrow keys nudge the selected point or handle 1mm (Shift: 1cm); Ctrl+Z undoes.
  useEffect(() => {
    function onKey(e) {
      if (e.target.closest?.("input, textarea")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
        return;
      }
      const step = e.shiftKey ? 1 : 0.1;
      const v = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!v || !sel || !shown) return;
      e.preventDefault();
      if (sel.part === "anchor") {
        const a = anchorOf(shown, sel.k);
        change(setAnchor(sel.k, { x: a.x + v[0], y: a.y + v[1] }));
      } else {
        const h = handlesOf(shown, sel.k)[sel.part];
        if (h) change(setHandle(sel.k, sel.part, { x: h.x + v[0], y: h.y + v[1] }));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function requestClose() {
    if (dirty) setAskClose(true);
    else onClose();
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await api.createMockup(orderId, { ...requestWith(allEdits), note });
      onSaved(res);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  const selEdit = sel ? edits[sel.k] || { dx: 0, dy: 0 } : null;
  const view = shown ? boundsOf(shown) : null;
  const pad = 3;
  const vb = view && `${view.minX - pad} ${view.minY - pad} ${view.maxX - view.minX + pad * 2} ${view.maxY - view.minY + pad * 2}`;
  const grid = [];
  if (view) {
    for (let x = Math.floor(view.minX - pad); x <= view.maxX + pad; x++) grid.push(<line key={`x${x}`} x1={x} y1={view.minY - pad} x2={x} y2={view.maxY + pad} className={x % 5 === 0 ? "pe-grid5" : "pe-grid"} />);
    for (let y = Math.floor(view.minY - pad); y <= view.maxY + pad; y++) grid.push(<line key={`y${y}`} x1={view.minX - pad} y1={y} x2={view.maxX + pad} y2={y} className={y % 5 === 0 ? "pe-grid5" : "pe-grid"} />);
  }
  const n = shown ? nodeCount(shown) : 0;
  const editedCount = editsList(edits).length;

  return (
    <div className="pe-overlay" role="dialog" aria-modal="true" aria-labelledby="pe-title">
      <div className="pe-panel">
        <header className="pe-head">
          <div>
            <h2 id="pe-title">Edit shape: {pieceName}</h2>
            <p className="pe-sub">
              v{mockup.version} · {variantLabel(options.gender, options.block)} · size {size}. The same change is made on every size.
            </p>
          </div>
          <button type="button" className="btn-add btn-inline btn-ghost" onClick={requestClose}>Close</button>
        </header>

        <div className="pe-body">
          <div className="pe-canvas">
            {!base && !error && <p className="pe-msg">Drafting the piece…</p>}
            {base && !basePiece && <p className="pe-msg">Size {size} has no {pieceName}.</p>}
            {shown && (
              <svg ref={svgRef} viewBox={vb} className="pe-svg" onPointerMove={onMove} onPointerUp={endDrag} onPointerCancel={endDrag} onPointerDown={() => setSel(null)}>
                <g>{grid}</g>
                {basePiece.foldEdge === "left" && <line className="pe-fold" x1={view.minX} y1={view.minY - pad} x2={view.minX} y2={view.maxY + pad} />}
                {cutShift && <path d={livePiece.cutPathData} className="pe-cut" transform={`translate(${cutShift.x},${cutShift.y})`} />}
                {fits && editedCount > 0 && <path d={outlinePath(baseOutline)} className="pe-draft" />}
                <path d={outlinePath(shown)} className="pe-piece" />
                {Array.from({ length: n }, (_, k) => {
                  const a = anchorOf(shown, k);
                  const h = handlesOf(shown, k);
                  const isSel = sel?.k === k;
                  return (
                    <g key={k}>
                      {isSel &&
                        ["in", "out"].map(
                          (side) =>
                            h[side] && (
                              <g key={side}>
                                <line x1={a.x} y1={a.y} x2={h[side].x} y2={h[side].y} className="pe-handle-line" />
                                <circle
                                  cx={h[side].x}
                                  cy={h[side].y}
                                  r={0.45}
                                  className={`pe-handle${sel.part === side ? " is-sel" : ""}`}
                                  onPointerDown={(e) => startDrag(e, k, side)}
                                />
                              </g>
                            ),
                        )}
                      <circle
                        cx={a.x}
                        cy={a.y}
                        r={0.6}
                        className={`pe-node${isSel && sel.part === "anchor" ? " is-sel" : ""}${edits[k] && (edits[k].dx || edits[k].dy || edits[k].in || edits[k].out) ? " is-moved" : ""}${fold.has(k) ? " is-fold" : ""}`}
                        onPointerDown={(e) => startDrag(e, k, "anchor")}
                      >
                        <title>{fold.has(k) ? "On the fold: moves up and down only" : `Point ${k + 1}`}</title>
                      </circle>
                    </g>
                  );
                })}
              </svg>
            )}
            {basePiece && !fits && (
              <p className="pe-msg pe-warn">Size {size} is drafted with a different number of points, so this edit isn't applied here. Edit it from another size.</p>
            )}
            <p className="pe-help">Drag a point · click a point to show its curve handles · arrow keys move 1 mm (Shift: 1 cm) · Ctrl+Z undoes. Grid: 1 cm squares, 5 cm lines.</p>
          </div>

          <aside className="pe-side">
            <section>
              <h3 className="ps-heading">Selected point</h3>
              {!sel && <p className="pe-note">Click a point on the piece.</p>}
              {sel && shown && (
                <div className="pe-fields">
                  <p className="pe-note">
                    {sel.part === "anchor" ? `Point ${sel.k + 1}` : `Point ${sel.k + 1}, ${sel.part === "in" ? "incoming" : "outgoing"} curve handle`}
                    {fold.has(sel.k) && sel.part === "anchor" ? " (on the fold)" : ""}
                  </p>
                  {sel.part === "anchor" && (
                    <div className="pe-xy">
                      {[
                        ["dx", "Moved across", fold.has(sel.k) && basePiece.foldEdge === "left"],
                        ["dy", "Moved down", fold.has(sel.k) && basePiece.foldEdge === "bottom"],
                      ].map(([key, label, locked]) => (
                        <label key={key}>
                          {label}
                          <span className="pe-input">
                            <input
                              id={`pe-${key}`}
                              type="number"
                              step="0.1"
                              disabled={locked}
                              value={selEdit[key] || 0}
                              onChange={(e) => {
                                const v = snap(Number(e.target.value) || 0);
                                const a = baseAnchor(sel.k);
                                const cur = { x: a.x + (selEdit.dx || 0), y: a.y + (selEdit.dy || 0) };
                                change(setAnchor(sel.k, key === "dx" ? { x: a.x + v, y: cur.y } : { x: cur.x, y: a.y + v }));
                              }}
                            />
                            cm
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => change(Object.fromEntries(Object.entries(edits).filter(([k]) => Number(k) !== sel.k)))}
                  >
                    Put this point back
                  </button>
                </div>
              )}
            </section>

            <section>
              <h3 className="ps-heading">Does it still sew?</h3>
              {live?.summaries && Object.keys(live.summaries).length > 0 ? (
                <PatternSummary summaries={live.summaries} sizeOrder={sizeOrder.filter((s) => live.summaries[s])} activeSize={size} onSize={setSize} />
              ) : (
                <p className="pe-note">{error ? "" : "Checking…"}</p>
              )}
            </section>

            {error && <p className="pe-msg pe-warn" role="alert">{error}</p>}

            <section className="pe-actions">
              <label className="pe-note-field">
                Revision note
                <input id="pe-note" type="text" value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
              <div className="pe-buttons">
                <button type="button" className="btn-add btn-inline btn-ghost" onClick={undo} disabled={!history.length}>Undo</button>
                <button type="button" className="btn-add btn-inline btn-ghost" onClick={() => change({})} disabled={!editedCount}>Reset this piece</button>
                <button type="button" className="btn-generate btn-inline" onClick={save} disabled={saving || !dirty}>
                  {saving ? "Saving…" : "Save as new revision"}
                </button>
              </div>
              {askClose && (
                <div className="pe-confirm" role="alertdialog" aria-label="Unsaved changes">
                  <span>Close without saving this edit?</span>
                  <button type="button" className="btn-add btn-inline btn-ghost" onClick={() => setAskClose(false)}>Keep editing</button>
                  <button type="button" className="btn-add btn-inline" onClick={onClose}>Discard</button>
                </div>
              )}
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
