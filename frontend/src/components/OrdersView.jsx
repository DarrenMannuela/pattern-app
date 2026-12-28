import { useEffect, useState } from "react";
import { api } from "../api";
import BackupStatus from "./BackupStatus.jsx";
import Icon from "./Icon.jsx";
import NewOrderPanel from "./NewOrderPanel.jsx";
import { GarmentTile } from "./GarmentIcons.jsx";
import { GARMENT_LABELS } from "../lib/garmentTypes.js";
import { STATUS_LABELS } from "../lib/orderStatus.js";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const pieces = (o) => (o.sizes || []).reduce((t, sz) => t + (Number(sz.quantity) || 0), 0);
const lastTouched = (o) => Date.parse(o.updatedAt || o.createdAt || 0) || 0;
const shortDate = (o) => {
  const t = lastTouched(o);
  return t ? new Date(t).toLocaleDateString("id-ID", { day: "numeric", month: "short" }) : "";
};

// Whether an order matches what was typed: its customer, contact, garment or number.
function matches(o, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [o.customerName, o.contactInfo, GARMENT_LABELS[o.garmentType] || o.garmentType, `#${o.id}`].some((v) => String(v || "").toLowerCase().includes(q));
}

export default function OrdersView({ onOpenOrder }) {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false); // the new-order panel is open
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  function reload() {
    api
      .listOrders()
      .then(setOrders)
      .catch((e) => setError(e.message));
  }

  useEffect(reload, []);

  // Most recently changed first, narrowed to what was searched for.
  const shown = (orders || [])
    .filter((o) => (statusFilter === "all" || o.status === statusFilter) && matches(o, query))
    .sort((a, b) => lastTouched(b) - lastTouched(a) || Number(b.id) - Number(a.id));

  async function handleDelete(o, e) {
    e.stopPropagation();
    const what = `"${o.customerName || "Untitled order"}" (${GARMENT_LABELS[o.garmentType] || o.garmentType}, ${plural(o.mockups?.length || 0, "revision")})`;
    if (!confirm(`Delete ${what}? This can't be undone.`)) return;
    try {
      await api.deleteOrder(o.id);
      reload();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <main className="page">
      <header className="page-head">
        <div>
          <h1>Orders</h1>
          <BackupStatus />
        </div>
        <button type="button" className="btn-add btn-inline" onClick={() => setCreating(true)}>
          <Icon name="plus" size={16} /> New order
        </button>
      </header>
      {creating && <NewOrderPanel onClose={() => setCreating(false)} onCreated={onOpenOrder} />}

      {orders && error && <p className="error" role="alert">{error}</p>}
      {!orders && !error && (
        <div className="order-list" role="status">
          <span className="visually-hidden">Loading orders…</span>
          {[0, 1, 2, 3, 4].map((i) => (
            <div className="order-row is-loading" key={i} aria-hidden="true">
              <span className="skeleton skeleton-tile" />
              <span className="skeleton skeleton-line" />
            </div>
          ))}
        </div>
      )}
      {!orders && error && (
        <div className="card empty load-failed" role="alert">
          <p>Couldn't load your orders.</p>
          <p className="load-failed-detail">{error}</p>
          <div className="load-failed-actions">
            <button
              className="btn-add btn-inline"
              onClick={() => {
                setError(null);
                reload();
              }}
            >
              Try again
            </button>
          </div>
        </div>
      )}
      {orders && orders.length === 0 && (
        <div className="step-empty">
          <p>No orders yet. Start one for a customer, then add its sizes, design the garment and plan the cutting.</p>
          <button type="button" className="btn-add btn-inline" onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} /> New order
          </button>
        </div>
      )}
      {orders && orders.length > 0 && (
        <>
          <div className="orders-toolbar">
            <div className="search-box">
              <Icon name="search" size={16} />
              <input
                type="search"
                className="orders-search"
                placeholder="Search customer, garment or number"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search orders"
              />
            </div>
            <div className="pm-fit-chips" role="radiogroup" aria-label="Show orders by status">
              {["all", ...Object.keys(STATUS_LABELS)].map((st) => {
                const n = st === "all" ? orders.length : orders.filter((o) => o.status === st).length;
                if (st !== "all" && !n) return null;
                return (
                  <button type="button" key={st} role="radio" aria-checked={statusFilter === st} className={`pm-ref-chip${statusFilter === st ? " pm-ref-chip-on" : ""}`} onClick={() => setStatusFilter(st)}>
                    {st === "all" ? "All" : STATUS_LABELS[st]} <span className="orders-chip-count">{n}</span>
                  </button>
                );
              })}
            </div>
          </div>
          {shown.length === 0 && (
            <div className="step-empty">
              <p>No orders match{query.trim() ? ` "${query.trim()}"` : ""}.</p>
              <button
                type="button"
                className="btn-add btn-inline btn-ghost"
                onClick={() => {
                  setQuery("");
                  setStatusFilter("all");
                }}
              >
                Show all orders
              </button>
            </div>
          )}
          {shown.length > 0 && (
            <div className="order-list">
              {shown.map((o) => (
                <div className="order-row" key={o.id} onClick={() => onOpenOrder(o.id)}>
                  <GarmentTile type={o.garmentType} colors={o.previewColors} />
                  <div className="order-row-main">
                    <button
                      type="button"
                      className="order-row-name"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenOrder(o.id);
                      }}
                    >
                      {o.customerName || "Untitled order"}
                    </button>
                    <span className="order-row-garment">
                      {GARMENT_LABELS[o.garmentType] || o.garmentType} · #{o.id}
                    </span>
                  </div>
                  <span className="order-status" data-status={o.status}>
                    {STATUS_LABELS[o.status] || o.status}
                  </span>
                  <span className="order-row-count">
                    {o.sizes?.length ? `${plural(o.sizes.length, "size")} · ${pieces(o)} pcs` : "No sizes yet"}
                  </span>
                  <span className="order-row-revisions">{o.mockups?.length ? plural(o.mockups.length, "revision") : "Not drafted"}</span>
                  <span className="order-row-date" title="Last changed">
                    {shortDate(o)}
                  </span>
                  <button type="button" className="icon-btn order-row-delete" onClick={(e) => handleDelete(o, e)} title="Delete order" aria-label={`Delete ${o.customerName || "order"}`}>
                    <Icon name="trash" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}
