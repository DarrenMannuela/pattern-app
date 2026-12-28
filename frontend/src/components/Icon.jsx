// The app's line icons, on a 20-unit grid, drawn in the text's own colour.
const PATHS = {
  back: <path d="M12 4.5 6.5 10l5.5 5.5" />,
  plus: <path d="M10 4v12M4 10h12" />,
  close: <path d="m5 5 10 10M15 5 5 15" />,
  check: <path d="m4.5 10.5 3.7 3.7 7.3-8" />,
  search: <><circle cx="9" cy="9" r="5" /><path d="m13 13 3.5 3.5" /></>,
  trash: <path d="M4 6h12M8 6V4.2h4V6M5.7 6l.7 10h7.2l.7-10M8.6 9v4.4M11.4 9v4.4" />,
  sun: <><circle cx="10" cy="10" r="3.2" /><path d="M10 2.6v1.8M10 15.6v1.8M2.6 10h1.8M15.6 10h1.8M4.8 4.8l1.2 1.2M14 14l1.2 1.2M4.8 15.2 6 14M14 6l1.2-1.2" /></>,
  moon: <path d="M16 11.8A6.6 6.6 0 0 1 8.2 4a6.6 6.6 0 1 0 7.8 7.8Z" />,
  undo: <path d="M7.5 4.5 4 8l3.5 3.5M4.4 8h7a4.3 4.3 0 0 1 0 8.6H8" />,
  redo: <path d="M12.5 4.5 16 8l-3.5 3.5M15.6 8h-7a4.3 4.3 0 0 0 0 8.6H12" />,
  sheet: <path d="M5.5 3h6l3 3v11h-9ZM11.3 3v3.2h3.2M7.7 9.6h4.6M7.7 12.6h4.6" />,
  details: <path d="M4 6h12M4 10h12M4 14h7" />,
};

export default function Icon({ name, size = 18 }) {
  return (
    <svg className="icon" viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
