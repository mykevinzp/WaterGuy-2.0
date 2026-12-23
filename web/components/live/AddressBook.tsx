"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type AddressInput, type SavedAddress } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

const EMPTY: AddressInput = { label: "", houseNo: "", street: "" };

// Saved delivery addresses: list, default, add, edit, delete. Hidden for non-customers.
export default function AddressBook() {
  const { sb } = useAccount();
  const [state, setState] = useState<"loading" | "ready" | "hidden">("loading");
  const [list, setList] = useState<SavedAddress[]>([]);
  const [form, setForm] = useState<AddressInput>(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [makeDefault, setMakeDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(() => {
    api.listAddresses(sb).then((r) => {
      if (r.ok) {
        setList(r.data);
        setState("ready");
      } else {
        setState("hidden");
      }
    });
  }, [sb]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  function reset() {
    setForm(EMPTY);
    setEditingId(null);
    setMakeDefault(false);
  }

  async function save() {
    setError(null);
    setNotice(null);
    const input = { label: form.label.trim(), houseNo: form.houseNo.trim(), street: form.street.trim() };
    if (!input.label || !input.houseNo || !input.street) return setError("Fill in the name, house number and street.");
    setBusy(true);
    const r = editingId
      ? await api.updateAddress(sb, editingId, input)
      : await api.addAddress(sb, input, makeDefault);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setNotice(editingId ? "Address updated." : "Address saved.");
    reset();
    refresh();
  }

  async function makeHome(id: string) {
    setError(null);
    setNotice(null);
    setBusy(true);
    const r = await api.setDefaultAddress(sb, id);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setNotice("Home address changed. Open orders keep their address.");
    refresh();
  }

  async function remove(id: string) {
    setError(null);
    setNotice(null);
    setBusy(true);
    const r = await api.deleteAddress(sb, id);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setNotice("Address deleted.");
    refresh();
  }

  function edit(a: SavedAddress) {
    setEditingId(a.id);
    setForm({ label: a.label, houseNo: a.houseNo, street: a.street });
    setMakeDefault(a.isDefault);
    setError(null);
    setNotice(null);
  }

  if (state !== "ready") return null;

  return (
    <div>
      <p className="wg-account-label">Delivery addresses</p>
      {list.map((a) => (
        <div key={a.id} className="wg-row" style={{ alignItems: "flex-start", gap: 8 }}>
          <div>
            <p className="wg-strong">
              {a.label}
              {a.isDefault && <span className="wg-muted"> · Default</span>}
            </p>
            <p className="wg-muted">{a.houseNo}, {a.street}</p>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" className="wg-chip" onClick={() => edit(a)}>Edit</button>
            {!a.isDefault && (
              <button type="button" className="wg-chip" disabled={busy} onClick={() => makeHome(a.id)}>Make home</button>
            )}
            {!a.isDefault && (
              <button type="button" className="wg-chip" disabled={busy} onClick={() => remove(a.id)}>Delete</button>
            )}
          </div>
        </div>
      ))}

      <div className="wg-pair">
        <div>
          <label htmlFor="addr-label">Name (e.g. Home, Mum&apos;s)</label>
          <input id="addr-label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
        </div>
        <div>
          <label htmlFor="addr-house">House number</label>
          <input id="addr-house" value={form.houseNo} onChange={(e) => setForm({ ...form, houseNo: e.target.value })} />
        </div>
      </div>
      <label htmlFor="addr-street">Street and area</label>
      <input id="addr-street" value={form.street} onChange={(e) => setForm({ ...form, street: e.target.value })} />
      {!editingId && (
        <label className="wg-row" style={{ gap: 8 }}>
          <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} />
          <span>Make this my home address</span>
        </label>
      )}
      {error && <p className="wg-err">{error}</p>}
      {notice && <p className="wg-muted">{notice}</p>}
      <button type="button" className="wg-primary" disabled={busy} onClick={save}>
        {editingId ? "Update address" : "Save address"}
      </button>
      {editingId && (
        <button type="button" className="wg-ghost" onClick={() => { reset(); setError(null); }}>Cancel edit</button>
      )}
    </div>
  );
}
