export default function StatBar({ result }) {
  if (!result) return null;

  return (
    <div className="statbar">
      <div className="stat">
        <div className="val">{result.totalHeight.toFixed(0)}</div>
        <div className="lbl">cm of fabric used</div>
      </div>
      <div className="stat hi">
        <div className="val">{result.efficiency.toFixed(1)}%</div>
        <div className="lbl">of the cloth becomes pieces</div>
      </div>
      <div className="stat">
        <div className="val">{result.wasteArea.toFixed(0)}</div>
        <div className="lbl">cm² wasted</div>
      </div>
      <div className="stat">
        <div className="val">{result.pieceCount}</div>
        <div className="lbl">pieces placed</div>
      </div>
    </div>
  );
}
