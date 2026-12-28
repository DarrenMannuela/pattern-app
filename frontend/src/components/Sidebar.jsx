import { useState } from "react";
import Icon from "./Icon.jsx";

const DEFAULT_COLOR = "#3e4f8f";

export default function Sidebar({
  fabricWidth,
  setFabricWidth,
  seamAllowance,
  setSeamAllowance,
  pieces,
  onAddPiece,
  onRemovePiece,
  onClearPieces,
  onGenerate,
  generating,
  error,
}) {
  const [name, setName] = useState("");
  const [width, setWidth] = useState(30);
  const [height, setHeight] = useState(40);
  const [qty, setQty] = useState(2);
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [fabric, setFabric] = useState("main");
  const [grainLocked, setGrainLocked] = useState(false);

  function handleAdd() {
    if (!width || !height || !qty) return;
    onAddPiece({
      name: name.trim() || "Piece",
      width: Number(width),
      height: Number(height),
      qty: Number(qty),
      color,
      grainLocked,
      ...(fabric === "contrast" ? { fabric } : {}),
    });
    setName("");
  }

  return (
    <aside className="sidebar">
      <h1>Cutting layout</h1>
      <p className="sub">Fits the pieces you list on one length of fabric. For a whole order, use the cutting plan in the order itself.</p>

      <div className="row2">
        <div className="field">
          <label htmlFor="ly-width">Fabric width (cm)</label>
          <input id="ly-width" type="number" min="20" value={fabricWidth} onChange={(e) => setFabricWidth(Number(e.target.value))} />
        </div>
        <div className="field" title="Room left around each piece. The cut outlines already include seam allowance.">
          <label htmlFor="ly-gap">Gap between (cm)</label>
          <input id="ly-gap" type="number" min="0" step="0.25" value={seamAllowance} onChange={(e) => setSeamAllowance(Number(e.target.value))} />
        </div>
      </div>

      <div className="sidebar-list-head">
        <h2>Pieces <span className="orders-chip-count">{pieces.length}</span></h2>
        {pieces.length > 1 && onClearPieces && (
          <button
            type="button"
            className="link-btn link-btn-danger"
            onClick={() => {
              if (confirm(`Remove all ${pieces.length} pieces from the layout? Orders aren't affected.`)) onClearPieces();
            }}
          >
            Clear all
          </button>
        )}
      </div>
      <ul className="piece-list">
        {pieces.map((p) => (
          <li className="piece" key={p.id}>
            <span className="swatch" style={{ background: p.color }} />
            <div className="info">
              <span className="name">{p.name}</span>
              <span className="dims">
                {p.width} × {p.height} cm, {p.qty} pcs
                {p.fabric === "contrast" && <span className="fabric-badge">contrast</span>}
              </span>
            </div>
            <button type="button" className="icon-btn" onClick={() => onRemovePiece(p.id)} aria-label={`Remove ${p.name}`} title="Remove">
              <Icon name="close" size={15} />
            </button>
          </li>
        ))}
        {pieces.length === 0 && <li className="piece-empty">No pieces yet. Send an order's pieces from its Cutting step, or add one here.</li>}
      </ul>

      <details className="add-piece">
        <summary><Icon name="plus" size={16} /> Add a piece</summary>
        <div className="field">
          <label htmlFor="ly-name">Name</label>
          <input id="ly-name" type="text" placeholder="e.g. Bodice front" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="row2">
          <div className="field">
            <label htmlFor="ly-w">Width (cm)</label>
            <input id="ly-w" type="number" min="1" value={width} onChange={(e) => setWidth(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="ly-h">Height (cm)</label>
            <input id="ly-h" type="number" min="1" value={height} onChange={(e) => setHeight(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="ly-q">Quantity</label>
            <input id="ly-q" type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
          </div>
        </div>
        <div className="row2">
          <div className="field">
            <label htmlFor="ly-fabric">Fabric</label>
            <select id="ly-fabric" className="select" value={fabric} onChange={(e) => setFabric(e.target.value)} title="A different fabric is laid out and counted separately">
              <option value="main">Main fabric</option>
              <option value="contrast">Contrast fabric</option>
            </select>
          </div>
          <div className="field field-color">
            <label htmlFor="ly-color">Colour</label>
            <input id="ly-color" type="color" value={color} onChange={(e) => setColor(e.target.value)} />
          </div>
        </div>
        <label className="check" title="It can be turned end for end, but not sideways.">
          <input type="checkbox" checked={grainLocked} onChange={(e) => setGrainLocked(e.target.checked)} />
          Keep along the grain
        </label>
        <button type="button" className="btn-add btn-ghost" onClick={handleAdd}>Add to the layout</button>
      </details>

      <div className="sidebar-foot">
        {error && <p className="error" role="alert">{error}</p>}
        <button type="button" className="btn-generate" onClick={onGenerate} disabled={pieces.length === 0 || generating}>
          {generating ? "Fitting the pieces…" : "Generate layout"}
        </button>
      </div>
    </aside>
  );
}
