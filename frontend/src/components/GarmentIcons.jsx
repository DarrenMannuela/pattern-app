// Small garment pictures for the type picker and the orders list, so a
// garment is recognised by its shape before its name is read. Simple shapes,
// not drawn from real pattern math. "gi-body" is the cloth and "gi-trim" the
// contrast (collar, bands): outlined on their own, filled in the order's own
// colours by .garment-tile.
const SHIRT = "M13 5.5 6 8.8 2 17l5.4 2.4L9 16.6V32h18V16.6l1.6 2.8L34 17l-4-8.2-7-3.3Q18 9.6 13 5.5Z";

const ICONS = {
  school_shirt: (
    <>
      <path className="gi-body" d={SHIRT} />
      <path className="gi-trim" d="M13.4 4.4 10.6 7l3.6 5L18 9ZM22.6 4.4 25.4 7l-3.6 5L18 9Z" />
      <path d="M18 9.4V32" />
      <path d="M20.8 17h4v4.4h-4Z" />
    </>
  ),
  polo_shirt: (
    <>
      <path className="gi-body" d={SHIRT} />
      <path className="gi-trim" d="M13.4 4.4 10.6 7l3.6 5L18 9ZM22.6 4.4 25.4 7l-3.6 5L18 9Z" />
      <path className="gi-trim" d="M16.6 10v7.4h2.8V10L18 9Z" />
      <path d="m3.2 14.8 5.2 2.4M32.8 14.8l-5.2 2.4" />
    </>
  ),
  pe_shirt: (
    <>
      <path className="gi-body" d={SHIRT} />
      <path className="gi-trim" d="M13 5.5Q18 9.6 23 5.5l-1.6-.8Q18 7.4 14.6 4.7Z" />
      <path className="gi-trim" d="m3.4 14.1 5 2.3-1 3L2 17ZM32.6 14.1l-5 2.3 1 3L34 17Z" />
    </>
  ),
  uniform_shirt: (
    <>
      <path className="gi-body" d={SHIRT} />
      <path className="gi-trim" d="M13 5.7 13.9 3h8.2l.9 2.7Q18 9.4 13 5.7Z" />
      <path d="M18 8v24M20.8 17h4M11.2 17h4" />
    </>
  ),
  pants: (
    <>
      <path className="gi-body" d="M10 4h16l2 28h-7L18 14l-3 18H8Z" />
      <path className="gi-trim" d="M10 4h16l.3 3.4H9.7Z" />
      <path d="M18 7.4V14M12.8 7.6l-2.6 4M23.2 7.6l2.6 4" />
    </>
  ),
  shorts: (
    <>
      <path className="gi-body" d="M9.5 6h17L30 26h-9.6L18 17l-2.4 9H6Z" />
      <path className="gi-trim" d="M9.5 6h17l.6 3.4H8.9Z" />
      <path d="M18 9.4V17" />
    </>
  ),
  skirt: (
    <>
      <path className="gi-body" d="M12 5h12l7 25.5Q18 33.5 5 30.5Z" />
      <path className="gi-trim" d="M12 5h12l.9 3.4H11.1Z" />
      <path d="m15 13-2.6 17M21 13l2.6 17" />
    </>
  ),
  custom: (
    <>
      <path className="gi-body" strokeDasharray="3 2.4" d="M13 5.5 6 8.8 2 17l5.4 2.4L9 16.6V32h13" />
      <path className="gi-trim" d="m30.5 11.5 3.4 3.4-12.4 12.4-4.6 1.2 1.2-4.6Z" />
    </>
  ),
  other: (
    <>
      <path d="M13 13V9.4a5 5 0 0 1 10 0V13" />
      <path className="gi-body" d="M7 13h22l1.6 19H5.4Z" />
      <path className="gi-trim" d="M14.4 19.5h7.2v6h-7.2Z" />
    </>
  ),
};

export default function GarmentIcon({ type, size = 36 }) {
  return (
    <svg className="garment-icon" viewBox="0 0 36 36" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {ICONS[type] || ICONS.other}
    </svg>
  );
}

// The garment in the order's own fabric and trim colours, on a tile.
export function GarmentTile({ type, colors, size = 48 }) {
  const style = { width: size, height: size };
  if (colors?.main) style["--cloth"] = colors.main;
  if (colors?.accent || colors?.main) style["--trim"] = colors.accent || colors.main;
  return (
    <span className="garment-tile" style={style}>
      <GarmentIcon type={type} size={Math.round(size * 0.74)} />
    </span>
  );
}
