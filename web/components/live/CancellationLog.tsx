"use client";
import { useCallback, useEffect, useState } from "react";
import { api, type CancellationRow } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

const when = (epoch: number) => new Date(epoch * 1000).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
const ACTOR: Record<string, string> = { customer: "Customer", supplier: "Supplier", support: "Support", system: "System" };

// Admin panel: cancellations that need a follow-up, with a button to mark each one done.
export default function CancellationLog() {
  const { sb } = useAccount();
  const [openOnly, setOpenOnly] = useState(true);
  const [rows, setRows] = useState<CancellationRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await api.adminCancellations(sb, openOnly);
    if (r.ok) {
      setRows(r.data);
      setError(null);
    } else {
      setError(r.error);
    }
  }, [sb, openOnly]);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      const r = await api.adminCancellations(sb, openOnly);
      if (!active) return;
      if (r.ok) {
        setRows(r.data);
        setError(null);
      } else {
        setError(r.error);
      }
    };
    poll();
    const t = setInterval(poll, 10000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [sb, openOnly]);

  async function setDone(row: CancellationRow, done: boolean) {
    const r = await api.adminMarkFollowup(sb, row.id, done);
    if (!r.ok) setError(r.error);
    else load();
  }

  return (
    <section className="wg-panel">
      <div className="wg-row">
        <p className="wg-strong">Cancellations</p>
        <label>
          <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} /> Open only
        </label>
      </div>
      {error && <p className="wg-err">{error}</p>}
      {rows && rows.length === 0 && <p className="wg-muted">Nothing to follow up.</p>}
      {rows?.map((row) => (
        <div key={row.id} className="wg-bell-item">
          <div className="wg-row">
            <span className="wg-strong">{row.reason}</span>
            <span className="wg-muted">{when(row.at)}</span>
          </div>
          <p className="wg-muted">
            {ACTOR[row.actor] ?? row.actor} · {row.from} → {row.to} · order {row.orderId.slice(0, 8)}
          </p>
          {row.note && <p className="wg-muted">Note: {row.note}</p>}
          <button className="wg-signout" onClick={() => setDone(row, !row.done)}>
            {row.done ? "Reopen" : "Mark follow-up done"}
          </button>
        </div>
      ))}
    </section>
  );
}
