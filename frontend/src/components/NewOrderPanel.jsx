import { useState } from "react";
import { api } from "../api";
import GarmentTypePicker from "./GarmentTypePicker";
import Panel from "./Panel.jsx";

// Starts an order: who it's for and what garment. The rest is filled in on
// the order itself.
export default function NewOrderPanel({ onClose, onCreated }) {
  const [name, setName] = useState("");
  const [garmentType, setGarmentType] = useState("school_shirt");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);

  async function create(e) {
    e.preventDefault();
    if (!name.trim() || creating) return;
    setCreating(true);
    setError(null);
    try {
      const order = await api.createOrder({ customerName: name.trim(), garmentType });
      onCreated(order.id);
    } catch (err) {
      setError(err.message);
      setCreating(false);
    }
  }

  return (
    <Panel
      title="New order"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-add btn-inline btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="new-order" className="btn-add btn-inline" disabled={creating || !name.trim()}>
            {creating ? "Creating…" : "Create order"}
          </button>
        </>
      }
    >
      <form id="new-order" onSubmit={create}>
        <div className="field">
          <label htmlFor="new-order-name">Customer or school</label>
          <input id="new-order-name" type="text" data-autofocus placeholder="e.g. SDN 01 Menteng" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field" role="group" aria-labelledby="new-order-garment">
          <span className="field-label" id="new-order-garment">Garment</span>
          <GarmentTypePicker value={garmentType} onChange={setGarmentType} />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
    </Panel>
  );
}
