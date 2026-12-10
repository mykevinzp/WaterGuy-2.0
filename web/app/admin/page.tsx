"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, type AdminOrder, type AdminSummary } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

const LIVE = ["REQUESTED", "ACCEPTED", "EN_ROUTE", "ARRIVED"];
const FLAG_LABEL: Record<string, string> = {
  PIN_LOCKED: "PIN locked",
  MANY_PIN_FAILS: "Many PIN fails",
  BAG_MISMATCH: "Bag mismatch",
  FAST_PIN: "Fast PIN",
  BUFFER_EXPIRED: "Handover window ended",
  SUPPORT_COMPLETED: "Support completed",
};

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;
const when = (epoch: number) => new Date(epoch * 1000).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });

export default function AdminPage() {
  const { state, sb, signOut } = useAccount();
  const [data, setData] = useState<AdminSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await api.adminSummary(sb);
    if (r.ok) {
      setData(r.data);
      setError(null);
    } else {
      setError(r.error);
    }
  }, [sb]);

  useEffect(() => {
    if (state.status !== "ready" || state.profile.role !== "admin") return;
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [state, load]);

  async function act(order: AdminOrder, kind: "unlock" | "complete" | "cancel") {
    const prompts = {
      unlock: "Reason for resetting the PIN (saved privately in the audit log):",
      complete: "Reason. Confirm you verified the customer by phone (saved privately in the audit log):",
      cancel: "Reason for cancelling (saved privately in the audit log):",
    };
    const reason = window.prompt(prompts[kind]);
    if (!reason || reason.trim().length < 3) return;
    if (kind === "complete" && !window.confirm("Mark this order delivered without the customer's PIN?")) return;

    setNotice(null);
    const r =
      kind === "unlock" ? await api.adminUnlockPin(sb, order.id, reason)
      : kind === "complete" ? await api.adminComplete(sb, order.id, reason)
      : await api.adminCancel(sb, order.id, reason);
    if (!r.ok) {
      setNotice(r.error);
    } else {
      setNotice("Done.");
      load();
    }
  }

  if (state.status === "loading") return <main className="wide"><p className="mut">Loading…</p></main>;
  if (state.status === "signed-out") {
    return <main><h1>Admin</h1><p><Link href="/sign-in">Sign in as an admin</Link></p></main>;
  }
  if (state.status === "no-profile") {
    return <main><h1>Admin</h1><p className="err">This account has no profile. Admin accounts are set up by hand.</p></main>;
  }
  if (state.status === "error") return <main><p className="err">{state.error}</p></main>;
  if (state.profile.role !== "admin") {
    return <main><h1>Admin</h1><p className="err">This account is not an admin.</p><p className="mut"><Link href="/">Home</Link></p></main>;
  }

  const m = data?.metrics;
  return (
    <main className="wide">
      <div className="row">
        <h1>Water Guy admin</h1>
        <button onClick={signOut}>Sign out</button>
      </div>
      {error && <p className="err">{error}</p>}
      {notice && <p className={notice === "Done." ? "ok" : "err"}>{notice}</p>}

      {m && (
        <>
          <div className="grid" style={{ marginTop: 8 }}>
            <Metric label="Orders" value={m.total} />
            <Metric label="Accepted" value={m.acceptedPct == null ? "–" : `${m.acceptedPct}%`} />
            <Metric label="Delivered" value={m.deliveredPct == null ? "–" : `${m.deliveredPct}%`} />
            <Metric label="Median delivery (min)" value={m.medianDeliveryMin ?? "–"} />
            <Metric label="Cancelled" value={m.cancelled} />
            <Metric label="Expired" value={m.expired} />
            <Metric label="Avg rating" value={m.avgRating ?? "–"} />
            <Metric label="Flagged" value={m.flagged} />
          </div>
          <details>
            <summary>Cancel reasons</summary>
            <p className="mut">
              {Object.entries(m.cancelReasons).map(([r, n]) => `${r} ×${n}`).join(" · ") || "None"}
            </p>
          </details>
        </>
      )}

      <h2>Recent orders</h2>
      {data?.orders.length === 0 && <p className="mut">No orders yet.</p>}
      {data?.orders.map((o) => {
        const live = LIVE.includes(o.status);
        return (
          <div className="card" key={o.id}>
            <div className="row">
              <span className={`badge ${o.status === "DELIVERED" ? "done" : live ? "" : "bad"}`}>{o.status}</span>
              <span className="mut">{when(o.createdAt)}</span>
            </div>
            <div style={{ marginTop: 6 }}>
              {o.flags.map((f) => <span key={f} className="badge flag">{FLAG_LABEL[f] ?? f}</span>)}
            </div>
            <div style={{ marginTop: 6 }}>
              <b>{o.bags} bags · {naira(o.price)}</b> · {o.address}
            </div>
            <div className="mut">Landmark: {o.landmark}</div>
            {o.supplier && <div className="mut">Supplier: {o.supplier}{o.supplierPhone ? ` · ${o.supplierPhone}` : ""}</div>}
            {o.customerPhone && <div className="mut">Customer phone: {o.customerPhone}</div>}
            {o.reason && <div className="mut">Reason: {o.reason}</div>}

            <div className="actions">
              {o.status === "ARRIVED" && o.flags.includes("PIN_LOCKED") && (
                <button onClick={() => act(o, "unlock")}>Reset PIN</button>
              )}
              {o.status === "ARRIVED" && (
                <button onClick={() => act(o, "complete")}>Mark delivered (no PIN)</button>
              )}
              {live && <button className="danger" onClick={() => act(o, "cancel")}>Cancel order</button>}
            </div>

            <details>
              <summary>Timeline</summary>
              <ol>
                {o.log.map((e, i) => (
                  <li key={i}>{new Date(e.at * 1000).toLocaleTimeString("en-NG")} · {e.actor} · {e.event}</li>
                ))}
              </ol>
            </details>
          </div>
        );
      })}
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="metric">
      <span className="mut">{label}</span>
      <b>{value}</b>
    </div>
  );
}
