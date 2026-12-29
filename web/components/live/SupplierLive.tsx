"use client";
import ThemeToggle from "@/components/ThemeToggle";
import { feedback } from "@/lib/feedback";
import { useCallback, useEffect, useState } from "react";
import { ErrorPanel } from "@/components/Brand";
import { Countdown, Keypad, useNow } from "@/components/live/common";
import PushPrompt from "@/components/live/PushPrompt";
import RateCustomers from "@/components/live/RateCustomers";
import NotificationBell from "@/components/live/NotificationBell";
import AppMenu from "@/components/live/AppMenu";
import { api, type Result, type SupplierBoard, type SupplierJob } from "@/lib/api";
import { fmtNaira } from "@/lib/format";
import { useAccount } from "@/lib/useAccount";
import { usePoll } from "@/lib/usePoll";
import { useBusy } from "@/lib/busy";

const ACTIVE = ["ACCEPTED", "EN_ROUTE", "ARRIVED"];

// Supplier board, driven by the database. Polls the server every 5 seconds.
export default function SupplierLive({ onSignOut }: { onSignOut: () => void }) {
  const { sb, state: accountState } = useAccount();
  const now = useNow();
  const [board, setBoard] = useState<SupplierBoard | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  useBusy(!board && !loadError);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Reloads the board on demand (after actions and on retry).
  const load = useCallback(async () => {
    const r = await api.supplierBoard(sb);
    if (r.ok) {
      setBoard(r.data);
      setLoadError(null);
    } else {
      setLoadError(r.error);
    }
  }, [sb]);

  // Polls the board every 5 seconds. The loop stops when the screen unmounts.
  usePoll(async (isActive) => {
    const r = await api.supplierBoard(sb);
    if (!isActive()) return;
    if (r.ok) {
      setBoard(r.data);
      setLoadError(null);
    } else {
      setLoadError(r.error);
    }
  }, 5000, sb);

  // While online, share this device's location so nearby requests reach this supplier.
  // Refreshed every 10 minutes; the database treats it as stale after 2 hours.
  const online = board?.online ?? false;
  useEffect(() => {
    if (!online || typeof navigator === "undefined" || !navigator.geolocation) return;
    const send = () =>
      navigator.geolocation.getCurrentPosition(
        (pos) => { api.setSupplierLocation(sb, pos.coords.latitude, pos.coords.longitude); },
        () => {},
        { maximumAge: 300000, timeout: 15000 },
      );
    send();
    const t = setInterval(send, 10 * 60 * 1000);
    return () => clearInterval(t);
  }, [online, sb]);

  // Runs a server action, shows its error if it fails, then reloads the board.
  async function run<T>(action: () => Promise<Result<T>>): Promise<boolean> {
    setBusy(true);
    setActionError(null);
    const r = await action();
    setBusy(false);
    if (!r.ok) setActionError(r.error);
    else feedback();
    await load();
    return r.ok;
  }

  // Checks a PIN. Returns the error to show, or null when the handover is confirmed.
  async function verify(jobId: string, pin: string): Promise<string | null> {
    setBusy(true);
    setActionError(null);
    const r = await api.verifyPin(sb, jobId, pin);
    setBusy(false);
    await load();
    if (!r.ok) return r.error;
    if (!r.data.ok) return r.data.error ?? "Wrong PIN.";
    return null;
  }

  if (loadError && !board) return <ErrorPanel message={loadError} onRetry={load} />;
  if (!board) return <p className="wg-muted">Loading…</p>;

  const jobs = board.jobs.filter((j) => ACTIVE.includes(j.status));
  const err = actionError
    ? <p className="wg-err">{actionError}</p>
    : loadError ? <p role="status" className="wg-muted">Can&apos;t refresh right now. Showing the last update.</p> : null;

  return (
    <>
      <header className="wg-brand wg-brand-row">
        <AppMenu onSignOut={onSignOut} role="supplier" profile={{ fullName: accountState.status === "ready" ? accountState.profile.fullName : "Water Guy" }} />
        <div className="wg-head-actions">
          <NotificationBell />
          <ThemeToggle />
        </div>
      </header>
      <PushPrompt />
      <RateCustomers />

      <section className="wg-panel wg-today">
        <div>
          <p className="wg-muted">Today</p>
          <p className="wg-strong">{board.stats.deliveredToday} deliveries</p>
          {board.stats.avg != null && <p className="wg-muted">★ {board.stats.avg.toFixed(1)} ({board.stats.count} ratings)</p>}
        </div>
        <span className="wg-h2">{fmtNaira(board.stats.valueToday)}</span>
      </section>

      <div className="wg-sticky-status">
      <button
        className={board.online ? "wg-status wg-status-on" : "wg-status"}
        aria-pressed={board.online}
        disabled={busy}
        onClick={() => run(() => api.setOnline(sb, !board.online))}
      >
        {board.online ? "You are online. Tap to go offline." : "You are offline. Tap to go online."}
      </button>
      </div>
      {err}

      {jobs.map((job) => (
        <JobCard
          key={job.id}
          job={job}
          now={now}
          busy={busy}
          onStart={() => run(() => api.startTrip(sb, job.id))}
          onArrived={() => run(() => api.markArrived(sb, job.id))}
          onVerify={(pin) => verify(job.id, pin)}
          onCancelTrip={(reason, note) => run(() => api.supplierCancelTrip(sb, job.id, reason, note))}
        />
      ))}

      {!board.online && (
        <section className="wg-panel wg-empty">
          <p className="wg-strong">You are offline</p>
          <p className="wg-muted">Go online to see requests near you.</p>
        </section>
      )}

      {board.online && board.open.length === 0 && (
        <section className="wg-panel wg-empty">
          <p className="wg-strong">You&apos;re online</p>
          <p className="wg-muted">Nearby requests will appear here as soon as customers place them.</p>
        </section>
      )}

      {board.online && board.open.map((r) => (
        <section className="wg-panel" key={r.id}>
          <div className="wg-row">
            <p className="wg-strong">{r.street}</p>
            {r.distanceKm != null
              ? <span className="wg-muted">{r.distanceKm} km away</span>
              : <span className="wg-muted">Turn on location to see distance</span>}
          </div>
          <p className="wg-muted">{r.landmark}</p>
          <div className="wg-row" style={{ marginTop: 12 }}>
            <span className="wg-h2">{r.bags} bags</span>
            <span className="wg-strong">{fmtNaira(r.price)}</span>
          </div>
          <p className="wg-muted">Accept within <Countdown until={r.acceptDeadline} now={now} expiredText="expired" /></p>
          <button className="wg-primary" style={{ marginTop: 12 }} disabled={busy} onClick={() => run(() => api.acceptOrder(sb, r.id))}>
            Accept {r.bags} bags
          </button>
        </section>
      ))}

      {board.online && board.taken.map((r) => (
        <section className="wg-panel wg-taken" key={`taken-${r.id}`} aria-label="Taken by another supplier">
          <div className="wg-row">
            <p className="wg-strong">{r.street}</p>
            {r.distanceKm != null && <span className="wg-muted">{r.distanceKm} km away</span>}
          </div>
          <div className="wg-row" style={{ marginTop: 12 }}>
            <span className="wg-h2">{r.bags} bags</span>
            <span className="wg-strong">{fmtNaira(r.price)}</span>
          </div>
          <p className="wg-muted">Taken by another supplier</p>
        </section>
      ))}
    </>
  );
}

function JobCard({
  job,
  now,
  busy,
  onStart,
  onArrived,
  onVerify,
  onCancelTrip,
}: {
  job: SupplierJob;
  now: number;
  busy: boolean;
  onStart: () => Promise<boolean>;
  onArrived: () => Promise<boolean>;
  onVerify: (pin: string) => Promise<string | null>;
  onCancelTrip: (reason: string, note: string) => Promise<boolean>;
}) {
  const phone = job.phone?.replace(/\s/g, "");
  return (
    <section className="wg-panel">
      <div className="wg-row">
        <p className="wg-strong">{job.customerName ?? "Customer"}</p>
        <span className="wg-muted">Hand over in <Countdown until={job.supplyDeadline} now={now} expiredText="time is up" /></span>
      </div>
      <p className="wg-strong">{job.address}</p>
      <p className="wg-muted">Landmark: {job.landmark}</p>
      {job.lat != null && job.lng != null && (
        <a
          className="wg-link-btn wg-link-btn-alt wg-linkbtn"
          href={`https://www.google.com/maps/search/?api=1&query=${job.lat},${job.lng}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open in Maps
        </a>
      )}
      {job.accessNote && <p className="wg-muted">Access: {job.accessNote}</p>}
      <div className="wg-row" style={{ marginTop: 10 }}>
        <span className="wg-muted">{job.bags} bags · collect in cash</span>
        <span className="wg-strong">{fmtNaira(job.price)}</span>
      </div>

      {phone && (
        <div className="wg-stack">
          <a className="wg-link-btn" href={`tel:${phone}`}>Call customer</a>
          <a className="wg-link-btn wg-link-btn-alt" href={`https://wa.me/${phone.replace(/^\+/, "")}`} target="_blank" rel="noopener">WhatsApp customer</a>
        </div>
      )}

      {job.status === "ACCEPTED" && (
        <button className="wg-primary" style={{ marginTop: 12 }} disabled={busy} onClick={onStart}>Start trip</button>
      )}
      {job.status === "EN_ROUTE" && (
        <button className="wg-primary" style={{ marginTop: 12 }} disabled={busy} onClick={onArrived}>I have arrived</button>
      )}
      {job.status === "ARRIVED" && <PinEntry job={job} busy={busy} onVerify={onVerify} />}
      {(job.status === "ACCEPTED" || job.status === "EN_ROUTE") && (
        <TripCancel
          reasons={job.cancelReasons.filter((r) => r.key.startsWith("TRIP_"))}
          busy={busy}
          onCancel={onCancelTrip}
        />
      )}
    </section>
  );
}

// Cancel an accepted or en-route trip. The request goes back on the board for other suppliers.
function TripCancel({
  reasons,
  busy,
  onCancel,
}: {
  reasons: { key: string; label: string }[];
  busy: boolean;
  onCancel: (reason: string, note: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");

  if (reasons.length === 0) return null;
  if (!open) {
    return (
      <button className="wg-ghost" style={{ marginTop: 12 }} disabled={busy} onClick={() => setOpen(true)}>
        Cancel trip
      </button>
    );
  }

  const needsNote = reason === "TRIP_OTHER";
  const noteOk = !needsNote || note.trim().length >= 3;

  return (
    <div style={{ marginTop: 12 }}>
      <p className="wg-muted">The request goes back to other suppliers. You cannot take it again.</p>
      <label htmlFor="trip-reason">Why are you cancelling?</label>
      <select id="trip-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
        <option value="" disabled>Choose a reason</option>
        {reasons.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
      </select>
      {needsNote && (
        <>
          <label htmlFor="trip-note">Short note (for support)</label>
          <input id="trip-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        </>
      )}
      <div className="wg-stack" style={{ marginTop: 8 }}>
        <button
          className="wg-danger"
          disabled={busy || !reason || !noteOk}
          onClick={async () => {
            if (await onCancel(reason, note.trim())) setOpen(false);
          }}
        >
          Confirm cancellation
        </button>
        <button className="wg-signout" onClick={() => setOpen(false)}>Keep trip</button>
      </div>
    </div>
  );
}

// Keypad for the customer's PIN. Checks automatically after six digits.
function PinEntry({ job, busy, onVerify }: { job: SupplierJob; busy: boolean; onVerify: (pin: string) => Promise<string | null> }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (job.pinLocked) {
    return <p className="wg-err">The PIN is locked. Ask the customer to check it in their app, or contact support.</p>;
  }

  async function digit(d: string) {
    if (busy || pin.length >= 6) return;
    const next = pin + d;
    setPin(next);
    setError(null);
    if (next.length === 6) {
      const e = await onVerify(next);
      setPin("");
      setError(e);
    }
  }

  return (
    <div style={{ marginTop: 12 }}>
      <p className="wg-strong">Ask for the handover PIN</p>
      <div className="wg-pin" aria-label="PIN entered so far">
        {Array.from({ length: 6 }).map((_, i) => (
          <span key={i} className={pin[i] ? "" : "wg-pin-empty"}>{pin[i] ?? "·"}</span>
        ))}
      </div>
      {error && <p className="wg-err">{error}</p>}
      <p className="wg-strong" aria-live="polite">{job.triesLeft} {job.triesLeft === 1 ? "attempt" : "attempts"} left</p>
      <Keypad onDigit={digit} onDelete={() => setPin(pin.slice(0, -1))} disabled={busy} />
    </div>
  );
}
