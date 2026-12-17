import { describe, expect, it } from "vitest";
import { anchorOf, applyNodeEdits, editsList, editsMap, foldNodes, handlesOf, nodeCount, outlinePath, parseOutline } from "../pathNodes.js";

// The shop sleeve as the backend drafts it: its last curve closes back on the
// crown, so the crown is point 0 and there are 5 points, not 6.
const SLEEVE = "M22.3,0.0 C8.9,0.0 3.3,8.0 0.0,8.5 L2.5,24.0 L42.0,24.0 L44.5,8.5 C41.2,8.0 35.6,0.0 22.3,0.0 Z";

describe("pathNodes", () => {
  it("numbers the points like the backend", () => {
    const o = parseOutline(SLEEVE);
    expect(nodeCount(o)).toBe(5);
    expect(anchorOf(o, 1)).toEqual({ x: 0, y: 8.5 });
    expect(handlesOf(o, 0).in).toEqual({ x: 35.6, y: 0 });
    expect(handlesOf(o, 0).out).toEqual({ x: 8.9, y: 0 });
    expect(handlesOf(o, 2)).toEqual({ in: null, out: null });
  });

  it("round-trips the path", () => {
    const o = parseOutline(SLEEVE);
    expect(parseOutline(outlinePath(o))).toEqual(o);
  });

  it("moves the crown with both its handles, and the closing curve's end", () => {
    const o = applyNodeEdits(parseOutline(SLEEVE), [{ i: 0, dx: 0, dy: -1, out: [2, 0] }]);
    expect(o.start).toEqual({ x: 22.3, y: -1 });
    expect(o.segs[0].c1).toEqual({ x: 10.9, y: -1 });
    expect(o.segs[4].p).toEqual({ x: 22.3, y: -1 });
    expect(o.segs[4].c2).toEqual({ x: 35.6, y: -1 });
  });

  it("keeps points on a fold on it", () => {
    const back = parseOutline("M0,0 L20,1 L22,30 L0,30 Z");
    expect([...foldNodes(back, "left")].sort()).toEqual([0, 3]);
    const o = applyNodeEdits(back, [{ i: 3, dx: 4, dy: 2 }], "left");
    expect(anchorOf(o, 3)).toEqual({ x: 0, y: 32 });
  });

  it("refuses an edit that doesn't fit this size", () => {
    expect(applyNodeEdits(parseOutline(SLEEVE), [{ i: 9, dx: 1, dy: 0 }])).toBeNull();
  });

  it("lists only real edits, to the millimetre", () => {
    const list = editsList({ 3: { dx: 0, dy: 0 }, 0: { dx: 0.04, dy: -1.04, in: [0, 0], out: [1.26, 0] } });
    expect(list).toEqual([{ i: 0, dx: 0, dy: -1, out: [1.3, 0] }]);
    expect(editsMap(list)[0]).toEqual({ dx: 0, dy: -1, in: null, out: [1.3, 0] });
  });
});
