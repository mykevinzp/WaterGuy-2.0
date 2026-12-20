"use client";
import ThemeToggle from "@/components/ThemeToggle";
import Link from "next/link";
import type { FormEvent, ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { ErrorPanel } from "@/components/Brand";
import CancellationLog from "@/components/live/CancellationLog";
import { api, type AdminOrder, type AdminSummary } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";
import Image from "next/image";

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

// Admin frame: wider than the customer and supplier screens, same brand header.
function Frame({ children, onSignOut }: { children: ReactNode; onSignOut?: () => void }) {
  return (
    <div className="wg-app">
      <div className="wg-screen wg-wide">
        <header className="wg-brand">
          <Image src="/logo.png" width={768} height={512} alt="Water Guy" className="wg-logo" />
          <div className="wg-head-actions">
            <ThemeToggle />
            {onSignOut && <button className="wg-signout" onClick={onSignOut}>Sign out</button>}
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}

export default function AdminPage() {
  const { state, sb, signOut } = useAccount();
  const [data, setData] = useState<AdminSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [username, setUsername] = useState("admin");
  const [adminPassword, setAdminPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwNotice, setPwNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Saves a new password for the signed-in admin to Supabase Auth.
  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwNotice(null);
    if (newPassword.length < 8) return setPwNotice({ ok: false, text: "Password must be at least 8 characters." });
    if (newPassword !== confirmPassword) return setPwNotice({ ok: false, text: "The two passwords do not match." });
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) return setPwNotice({ ok: false, text: error.message });
    setNewPassword("");
    setConfirmPassword("");
    setPwNotice({ ok: true, text: "Password saved. Use it next time you sign in." });
  }

  // Admin login: the username "admin" signs in to the admin account whose email is set in NEXT_PUBLIC_ADMIN_EMAIL.
  async function adminLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    const adminEmail = process.env.NEXT_PUBLIC_ADMIN_EMAIL;
    if (!adminEmail) return setLoginError("Admin email is not set. Add NEXT_PUBLIC_ADMIN_EMAIL to web/.env.local and restart.");
    if (username.trim().toLowerCase() !== "admin") return setLoginError("Wrong username or password.");
    setLoginBusy(true);
    const { error } = await sb.auth.signInWithPassword({ email: adminEmail, password: adminPassword });
    if (error) {
      setLoginBusy(false);
      return setLoginError("Wrong username or password.");
    }
    // Reload so the account check runs with the new session. Non-admin accounts are refused there.
    location.reload();
  }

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
    let active = true;
    const poll = async () => {
      const r = await api.adminSummary(sb);
      if (!active) return;
      if (r.ok) {
        setData(r.data);
        setError(null);
      } else {
        setError(r.error);
      }
    };
    poll();
    const t = setInterval(poll, 5000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [state, sb]);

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

  if (state.status === "loading") return <Frame><p className="wg-muted">Loading…</p></Frame>;
  if (state.status === "signed-out") {
    return (
      <Frame>
        <h1 className="wg-title">Welcome to admin login</h1>
        <form className="wg-panel" onSubmit={adminLogin}>
          <label htmlFor="admin-user">Username</label>
          <input id="admin-user" autoComplete="username" required value={username}
                 onChange={(e) => setUsername(e.target.value)} />
          <label htmlFor="admin-pass">Password</label>
          <input id="admin-pass" type="password" autoComplete="current-password" required value={adminPassword}
                 onChange={(e) => setAdminPassword(e.target.value)} />
          {loginError && <p className="wg-err">{loginError}</p>}
          <button className="wg-primary" disabled={loginBusy}>{loginBusy ? "Signing in…" : "Sign in"}</button>
        </form>
      </Frame>
    );
  }
  if (state.status === "no-profile") {
    return (
      <Frame>
        <h1 className="wg-title">Admin</h1>
        <p className="wg-err">This account has no profile. Admin accounts are set up by hand.</p>
      </Frame>
    );
  }
  if (state.status === "error") return <Frame><ErrorPanel message={state.error} onRetry={() => location.reload()} /></Frame>;
  if (state.profile.role !== "admin") {
    return (
      <Frame>
        <h1 className="wg-title">Admin</h1>
        <p className="wg-err">This account is not an admin.</p>
        <p className="wg-muted"><Link href="/">Home</Link></p>
      </Frame>
    );
  }

  const m = data?.metrics;
  return (
    <Frame onSignOut={signOut}>
      <h1 className="wg-title">Admin</h1>
      <details className="wg-details">
        <summary>Change admin password</summary>
        <form className="wg-panel" onSubmit={changePassword}>
          <label htmlFor="new-pw">New password (at least 8 characters)</label>
          <input id="new-pw" type="password" autoComplete="new-password" required value={newPassword}
                 onChange={(e) => setNewPassword(e.target.value)} />
          <label htmlFor="confirm-pw">Confirm new password</label>
          <input id="confirm-pw" type="password" autoComplete="new-password" required value={confirmPassword}
                 onChange={(e) => setConfirmPassword(e.target.value)} />
          {pwNotice && <p className={pwNotice.ok ? "wg-ok" : "wg-err"}>{pwNotice.text}</p>}
          <button className="wg-primary">Save password</button>
        </form>
      </details>
      {error && <ErrorPanel message={error} onRetry={load} />}
      {notice && <p className={notice === "Done." ? "wg-ok" : "wg-err"}>{notice}</p>}

      {m && (
        <>
          <div className="wg-metrics">
            <Metric label="Orders" value={m.total} />
            <Metric label="Accepted" value={m.acceptedPct == null ? "–" : `${m.acceptedPct}%`} />
            <Metric label="Delivered" value={m.deliveredPct == null ? "–" : `${m.deliveredPct}%`} />
            <Metric label="Median delivery (min)" value={m.medianDeliveryMin ?? "–"} />
            <Metric label="Cancelled" value={m.cancelled} />
            <Metric label="Expired" value={m.expired} />
            <Metric label="Avg rating" value={m.avgRating ?? "–"} />
            <Metric label="Flagged" value={m.flagged} />
          </div>
          <details className="wg-details">
            <summary>Cancel reasons</summary>
            <p className="wg-admin-meta">
              {Object.entries(m.cancelReasons).map(([r, n]) => `${r} ×${n}`).join(" · ") || "None"}
            </p>
          </details>
        </>
      )}

      <h2 className="wg-section">Cancellations</h2>
      <CancellationLog />

      <h2 className="wg-section">Recent orders</h2>
      {data?.orders.length === 0 && (
        <section className="wg-panel wg-empty">
          <p className="wg-strong">No orders yet</p>
          <p className="wg-muted">Orders appear here as customers request water.</p>
        </section>
      )}
      {data?.orders.map((o) => {
        const live = LIVE.includes(o.status);
        const pillClass = o.status === "DELIVERED" ? "done" : live ? "" : "bad";
        return (
          <section className="wg-panel" key={o.id}>
            <div className="wg-row">
              <span className={`wg-status-pill ${pillClass}`}>{o.status}</span>
              <span className="wg-muted">{when(o.createdAt)}</span>
            </div>
            {o.flags.length > 0 && (
              <div style={{ marginTop: 8 }}>
                {o.flags.map((f) => <span key={f} className="wg-flag">{FLAG_LABEL[f] ?? f}</span>)}
              </div>
            )}
            <div style={{ marginTop: 8 }}>
              <b>{o.bags} bags · {naira(o.price)}</b> · {o.address}
            </div>
            <p className="wg-admin-meta">Landmark: {o.landmark}</p>
            {o.supplier && <p className="wg-admin-meta">Supplier: {o.supplier}{o.supplierPhone ? ` · ${o.supplierPhone}` : ""}</p>}
            {o.customerPhone && <p className="wg-admin-meta">Customer phone: {o.customerPhone}</p>}
            {o.reason && <p className="wg-admin-meta">Reason: {o.reason}</p>}

            <div className="wg-stack">
              {o.status === "ARRIVED" && o.flags.includes("PIN_LOCKED") && (
                <button className="wg-ghost" onClick={() => act(o, "unlock")}>Reset PIN</button>
              )}
              {o.status === "ARRIVED" && (
                <button className="wg-ghost" onClick={() => act(o, "complete")}>Mark delivered (no PIN)</button>
              )}
              {live && <button className="wg-danger" onClick={() => act(o, "cancel")}>Cancel order</button>}
            </div>

            <details className="wg-details">
              <summary>Timeline</summary>
              <ol className="wg-timeline">
                {o.log.map((e, i) => (
                  <li key={i}>{new Date(e.at * 1000).toLocaleTimeString("en-NG")} · {e.actor} · {e.event}</li>
                ))}
              </ol>
            </details>
          </section>
        );
      })}
    </Frame>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="wg-metric">
      <span className="wg-muted">{label}</span>
      <b>{value}</b>
    </div>
  );
}
