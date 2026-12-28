import { useEffect, useId, useRef } from "react";
import Icon from "./Icon.jsx";

// A dialog over the page: in the middle, or as a drawer from the right with
// `side`; on a phone both rise from the bottom. The browser's own <dialog>
// keeps the keyboard inside it, closes it on Escape and gives focus back.
// Render it only while it's open.
export default function Panel({ title, side = false, onClose, footer, children }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el.open) el.showModal();
    el.querySelector("[data-autofocus]")?.focus(); // else the browser picks the Close button
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`panel${side ? " panel-side" : ""}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A press on the dimmed page, not one that began on the panel (dragging
      // across a text box to select it can end outside).
      onPointerDown={(e) => e.target === ref.current && onClose()}
    >
      <div className="panel-box">
        <header className="panel-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        <div className="panel-body">{children}</div>
        {footer && <footer className="panel-foot">{footer}</footer>}
      </div>
    </dialog>
  );
}
