"use client";
import PushPrompt from "@/components/live/PushPrompt";
import { feedback } from "@/lib/feedback";
import NotificationBell from "@/components/live/NotificationBell";
import ThemeToggle from "@/components/ThemeToggle";
import { useCallback, useEffect, useState } from "react";
import ReminderCountdown from "@/components/live/ReminderCountdown";
import type { WaterStats } from "@/lib/api";
import { ErrorPanel, WaterLevel } from "@/components/Brand";
import { BagStepper, Countdown, PinTiles, useNow } from "@/components/live/common";
import { api, type CustomerOrder, type CustomerStatus, type Result, type SavedAddress } from "@/lib/api";
import { fmtNaira } from "@/lib/format";
import { useAccount } from "@/lib/useAccount";
import { usePoll } from "@/lib/usePoll";
import { usePricing } from "@/lib/usePricing";
import AppMenu from "@/components/live/AppMenu";
import HydrationReminder from "@/components/live/HydrationReminder";
import WaterTracker from "@/components/live/WaterTracker";
import { useBusy } from "@/lib/busy";

// Customer ordering screens, driven by the database. Polls the server every 5 seconds.
export default function CustomerLive({ address, onSignOut, hydrationHours, hydrationOff }: { address?: string; onSignOut: () => void; hydrationHours?: number | null; hydrationOff?: boolean }) {
  const { sb, state: accountState } = useAccount();
  const now = useNow();
  const [status, setStatus] = useState<CustomerStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  useBusy(!status && !loadError);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await api.customerStatus(sb);
    if (r.ok) {
      setStatus(r.data);
      setLoadError(null);
    } else {
      setLoadError(r.error);
    }
  }, [sb]);

  usePoll(async (isActive) => {
    const r = await api.customerStatus(sb);
    if (!isActive()) return;
    if (r.ok) {
      setStatus(r.data);
      setLoadError(null);
    } else {
      setLoadError(r.error);
    }
  }, 5000, sb);

  // Runs a server action, shows its error if it fails, then reloads the order.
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

  if (loadError && !status) {
    return <ErrorPanel message={loadError} onRetry={load} />;
  }
  if (!status) return <p className="wg-muted">Loading your request…</p>;

  const order = status.order;
  // A failed background refresh keeps the last update on screen and says so, without blocking the page.
  const err = actionError
    ? <p className="wg-err">{actionError}</p>
    : loadError ? <p role="status" className="wg-muted">Can&apos;t refresh right now. Showing the last update.</p> : null;

  return (
    <>
      <header className="wg-brand wg-brand-row">
        <AppMenu onSignOut={onSignOut} role="customer" profile={{ fullName: accountState.status === "ready" ? accountState.profile.fullName : "Water Guy" }} />
        <div className="wg-head-actions">
          <NotificationBell />
          <ThemeToggle />
        </div>
      </header>
      <PushPrompt />

      {!order && (
        <OrderForm
          reminder={<HydrationReminder hydrationHours={hydrationHours} hydrationOff={hydrationOff} />}
          address={address}
          busy={busy}
          error={err}
          onRequest={async (bags, landmark, accessNote, pin, addressId, recipient) => {
            // Use the pin the customer set; otherwise capture one now. If sharing is refused, the request still goes through.
            const spot = pin ?? (await currentPosition());
            return run(() => api.requestOrderAt(sb, {
              bags,
              landmark,
              accessNote,
              lat: spot?.lat,
              lng: spot?.lng,
              addressId,
              recipientName: recipient?.name ?? null,
              recipientPhone: recipient?.phone ?? null,
              recipientHouse: recipient?.houseNo ?? null,
              recipientStreet: recipient?.street ?? null,
            }));
          }}
        />
      )}

      {order && ["ACCEPTED", "EN_ROUTE", "ARRIVED"].includes(order.status) && <ProgressSteps status={order.status} />}

      {order?.status === "REQUESTED" && (
        <section className="wg-panel">
          <div className="wg-hero">
            <WaterLevel pct={25} label="Waiting for a supplier" />
            <div>
              <h1 className="wg-title">Finding a supplier</h1>
              <p className="wg-lede">{order.bags} bags to {order.address}. A supplier nearby has about <Countdown until={order.acceptDeadline} now={now} expiredText="no time left" /> to accept.</p>
            </div>
          </div>
          {err}
          <CancelOrder order={order} busy={busy} onCancel={(reason) => run(() => api.cancelOrder(sb, order.id, reason))} />
        </section>
      )}

      {order && (order.status === "ACCEPTED" || order.status === "EN_ROUTE") && (
        <>
          <section className="wg-panel">
            <div className="wg-hero">
              <WaterLevel pct={60} label="Supplier on the way" />
              <div>
                <h1 className="wg-title">{order.status === "EN_ROUTE" ? "On the way" : "Accepted"}</h1>
                <p className="wg-lede">Your supplier will call you when they are close.</p>
              </div>
            </div>
          </section>
          {order.supplier && <SupplierCard supplier={order.supplier} />}
          {order.lat != null && order.lng != null && <ShareLocation lat={order.lat} lng={order.lng} />}
          <PinPanel order={order} />
          {err}
          <CancelOrder order={order} busy={busy} onCancel={(reason) => run(() => api.cancelOrder(sb, order.id, reason))} />
        </>
      )}

      {order?.status === "ARRIVED" && (
        <>
          <section className="wg-panel">
            <div className="wg-hero">
              <WaterLevel pct={90} label="Supplier has arrived" />
              <div>
                <h1 className="wg-title">Your supplier is here</h1>
                <p className="wg-lede">Give them this PIN to confirm the handover. Pay the supplier in cash.</p>
              </div>
            </div>
          </section>
          <PinPanel order={order} />
          <section className="wg-panel">
            <p className="wg-muted">Handover window: <Countdown until={order.bufferDeadline ?? order.supplyDeadline} now={now} expiredText="ended" /></p>
            {order.pinLocked && <p className="wg-err">The PIN is locked after too many wrong tries. Contact support.</p>}
            {order.canRegen && (
              <button className="wg-ghost" disabled={busy} onClick={() => run(() => api.regeneratePin(sb, order.id))}>
                Get a new PIN
              </button>
            )}
          </section>
          {err}
        </>
      )}

      {order?.status === "DELIVERED" && (
        <DeliveredPanel
          order={order}
          busy={busy}
          error={err}
          onConfirm={(bags) => run(() => api.confirmBags(sb, order.id, bags))}
          onRate={(stars) => run(() => api.rateOrder(sb, order.id, stars))}
          onDone={() => run(() => api.dismissOrder(sb, order.id))}
        />
      )}

      {order && (order.status === "CANCELLED" || order.status === "EXPIRED") && (
        <section className="wg-panel">
          <h1 className="wg-title">{order.status === "EXPIRED" ? "Request expired" : "Request cancelled"}</h1>
          <p className="wg-lede">{order.reason ?? "No supplier handed over the bags in time."}</p>
          {err}
          <button className="wg-primary" disabled={busy} onClick={() => run(() => api.dismissOrder(sb, order.id))}>
            Order again
          </button>
        </section>
      )}
    </>
  );
}

function OrderForm({
  address,
  busy,
  error,
  onRequest,
  reminder,
}: {
  address?: string;
  reminder?: React.ReactNode;
  busy: boolean;
  error: React.ReactNode;
  onRequest: (
    bags: number,
    landmark: string,
    accessNote: string,
    pin: Spot | null,
    addressId: string | null,
    recipient: { name: string; phone: string; houseNo: string; street: string } | null,
  ) => Promise<boolean>;
}) {
  const pricing = usePricing();
  const [bags, setBags] = useState(10);
  const [moreBags, setMoreBags] = useState("");
  const [waterStats, setWaterStats] = useState<WaterStats | null>(null);
  const chooseBags = (n: number) => { setBags(n); setMoreBags(n > 20 ? String(n) : ""); };
  const [landmark, setLandmark] = useState("");
  const [accessNote, setAccessNote] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [pin, setPin] = useState<Spot | null>(null);
  const [pinBusy, setPinBusy] = useState(false);
  const [pinNote, setPinNote] = useState<string | null>(null);
  // Two short steps: how many bags, then where to bring them.
  const [step, setStep] = useState<1 | 2>(1);
  const { sb } = useAccount();
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [forOther, setForOther] = useState(false);
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [recipientHouse, setRecipientHouse] = useState("");
  const [recipientStreet, setRecipientStreet] = useState("");

  useEffect(() => {
    api.listAddresses(sb).then((r) => {
      if (!r.ok) return;
      setAddresses(r.data);
      setAddressId((cur) => cur ?? r.data.find((a) => a.isDefault)?.id ?? r.data[0]?.id ?? null);
    });
  }, [sb]);

  if (!pricing) return <section className="wg-panel"><p className="wg-muted">Loading prices…</p></section>;

  async function submit() {
    if (!landmark.trim()) return setLocalError("Add a landmark so the supplier can find your gate.");
    if (!forOther && !addressId) return setLocalError("Add a delivery address in your account menu first.");
    if (forOther && !recipientName.trim()) return setLocalError("Enter the recipient's name.");
    if (forOther && !recipientPhone.trim()) return setLocalError("Enter the recipient's phone number.");
    if (forOther && !recipientHouse.trim()) return setLocalError("Enter the recipient's house number.");
    if (forOther && !recipientStreet.trim()) return setLocalError("Enter the recipient's street and area.");
    setLocalError(null);
    const recipient = forOther
      ? { name: recipientName.trim(), phone: recipientPhone.trim(), houseNo: recipientHouse.trim(), street: recipientStreet.trim() }
      : null;
    await onRequest(bags, landmark.trim(), accessNote.trim(), pin, forOther ? null : addressId, recipient);
  }

  async function usePin() {
    setPinBusy(true);
    setPinNote(null);
    const spot = await currentPosition();
    setPinBusy(false);
    if (spot) setPin(spot);
    else setPinNote("Location not shared. Allow location in your browser, or the request goes through without a pin.");
  }

  if (step === 1) {
    return (
      <>
        <WaterTracker reminder={reminder} onStats={setWaterStats} />
        <ReminderCountdown next={waterStats?.nextReminder} />
        <section className="wg-panel wg-request-card">
          <div className="wg-glass-inner">
          <h1 className="wg-card-title">Request water</h1>
          <div className="wg-row">
            <span className="wg-muted" style={{ marginLeft: "auto" }}>{fmtNaira(pricing.pricePerBag)} a bag</span>
          </div>
          <BagStepper value={bags} onChange={chooseBags} min={pricing.minBags} max={pricing.maxBags} />
          <div className="wg-chips">
            {[5, 10, 20]
              .filter((n) => n >= pricing.minBags && n <= pricing.maxBags)
              .map((n) => (
                <button key={n} type="button" className="wg-chip" aria-pressed={bags === n} onClick={() => chooseBags(n)}>
                  {n} bags
                </button>
              ))}
          </div>
          {pricing.maxBags > 20 && (
            <div className="wg-more-row">
              <label htmlFor="bags-more">input number of bag here</label>
              <input
                id="bags-more"
                className="wg-more-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}                placeholder="e.g. 25"
                value={moreBags}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                  setMoreBags(digits);
                  const n = Number(digits);
                  if (n >= pricing.minBags && n <= pricing.maxBags) setBags(n);
                }}
                onBlur={() => {
                  const n = Number(moreBags);
                  if (!(n >= pricing.minBags && n <= pricing.maxBags)) setMoreBags(bags > 20 ? String(bags) : "");
                }}
              />
            </div>
          )}
          <p className="wg-muted">Minimum {pricing.minBags} bags. Total {fmtNaira(bags * pricing.pricePerBag)}, paid in cash at handover.</p>
          <button className="wg-primary wg-request-next" onClick={() => setStep(2)}>
            Next · {bags} bags · {fmtNaira(bags * pricing.pricePerBag)}
          </button>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <section className="wg-panel">
        <h1 className="wg-card-title">Where do we bring it?</h1>
        <p className="wg-muted">{bags} bags · {fmtNaira(bags * pricing.pricePerBag)} cash at handover</p>
        <div className="wg-row" style={{ marginTop: 12 }}>
          <div>
            <p className="wg-strong">Drop pin at your door</p>
            <p className="wg-muted">{pin ? "Location saved" : "No pin yet"}</p>
          </div>
          <button type="button" className="wg-chip" disabled={pinBusy} onClick={usePin}>
            {pinBusy ? "Finding…" : pin ? "Update" : "Use my location"}
          </button>
        </div>
        {pinNote && <p className="wg-muted">{pinNote}</p>}
        <label style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
          <input
            type="checkbox"
            checked={forOther}
            onChange={(e) => setForOther(e.target.checked)}
            style={{ width: 20, height: 20, margin: 0, flex: "none" }}
          />
          <span>Requesting for someone else</span>
        </label>
        {forOther ? (
          <>
            <div className="wg-pair">
              <div>
                <label htmlFor="recipient-name">Recipient&apos;s name</label>
                <input id="recipient-name" value={recipientName} maxLength={120} onChange={(e) => setRecipientName(e.target.value)} placeholder="Who the supplier should ask for" />
              </div>
              <div>
                <label htmlFor="recipient-phone">Recipient&apos;s phone</label>
                <input id="recipient-phone" value={recipientPhone} maxLength={20} onChange={(e) => setRecipientPhone(e.target.value)} placeholder="0809 000 0000" inputMode="tel" />
              </div>
            </div>
            <div className="wg-pair">
              <div>
                <label htmlFor="recipient-house">Recipient&apos;s house number</label>
                <input id="recipient-house" value={recipientHouse} maxLength={30} onChange={(e) => setRecipientHouse(e.target.value)} placeholder="e.g. 14" />
              </div>
              <div>
                <label htmlFor="recipient-street">Recipient&apos;s street and area</label>
                <input id="recipient-street" value={recipientStreet} maxLength={160} onChange={(e) => setRecipientStreet(e.target.value)} placeholder="e.g. Bode Thomas Street, Surulere" />
              </div>
            </div>
            <p className="wg-muted">You get the PIN and updates. Pass the PIN to the recipient at handover.</p>
          </>
        ) : (
          <>
            <p className="wg-muted">Deliver to</p>
            {addresses.length > 0 ? (
              <select value={addressId ?? ""} onChange={(e) => setAddressId(e.target.value)}>
                {addresses.map((a) => (
                  <option key={a.id} value={a.id}>{a.label}: {a.houseNo}, {a.street}</option>
                ))}
              </select>
            ) : (
              <p className="wg-strong">{address || "Add a delivery address in your account menu"}</p>
            )}
          </>
        )}
        <label htmlFor="landmark">Nearest landmark</label>
        <input id="landmark" value={landmark} maxLength={160} onChange={(e) => setLandmark(e.target.value)} placeholder="e.g. opposite the blue gate" />
        <label htmlFor="access">Access note (optional)</label>
        <input id="access" value={accessNote} maxLength={200} onChange={(e) => setAccessNote(e.target.value)} placeholder="e.g. call when you reach the gate" />
      </section>
      {localError && <p role="alert" className="wg-err">{localError}</p>}
      {error}
      <button className="wg-primary" disabled={busy} onClick={submit}>
        {busy ? "Sending…" : `Request ${bags} bags`}
      </button>
      <button type="button" className="wg-ghost" onClick={() => { setStep(1); setLocalError(null); }}>Back</button>
    </>
  );
}

type Spot = { lat: number; lng: number };

// Current position, or null when location is unavailable or refused.
function currentPosition(): Promise<Spot | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { maximumAge: 300000, timeout: 10000 },
    );
  });
}

// Lets the customer send their saved pin to the supplier (system share sheet, or WhatsApp).
function ShareLocation({ lat, lng }: { lat: number; lng: number }) {
  const url = `https://www.google.com/maps?q=${lat},${lng}`;
  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: "My delivery spot", text: "Water Guy delivery spot", url });
      } catch {
        // Cancelled by the person; nothing to do.
      }
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`My Water Guy delivery spot: ${url}`)}`, "_blank", "noopener");
  }
  return (
    <section className="wg-panel">
      <p className="wg-strong">Share my location</p>
      <p className="wg-muted">Send your pin if the supplier cannot find your gate.</p>
      <button type="button" className="wg-ghost" onClick={share}>Share my pin</button>
    </section>
  );
}

function SupplierCard({ supplier }: { supplier: NonNullable<CustomerOrder["supplier"]> }) {
  const phone = supplier.phone?.replace(/\s/g, "");
  return (
    <section className="wg-panel">
      <p className="wg-strong">{supplier.fullName}</p>
      <p className="wg-muted">
        {supplier.company}
        {supplier.rating.avg != null && ` · ★ ${supplier.rating.avg.toFixed(1)} (${supplier.rating.count} ratings)`}
      </p>
      {phone && (
        <div className="wg-stack">
          <a className="wg-link-btn" href={`tel:${phone}`}>Call supplier</a>
          <a className="wg-link-btn wg-link-btn-alt" href={`https://wa.me/${phone.replace(/^\+/, "")}`} target="_blank" rel="noopener">WhatsApp supplier</a>
        </div>
      )}
    </section>
  );
}

// Four steps from accepted to delivered; the current step is highlighted.
function ProgressSteps({ status }: { status: string }) {
  const labels = ["Accepted", "On the way", "Arrived", "Delivered"];
  const current = status === "EN_ROUTE" ? 1 : status === "ARRIVED" ? 2 : 0;
  return (
    <ol className="wg-steps" aria-label="Delivery progress">
      {labels.map((label, i) => (
        <li key={label} className={i < current ? "done" : i === current ? "now" : undefined} aria-current={i === current ? "step" : undefined}>
          {label}
        </li>
      ))}
    </ol>
  );
}

// The PIN is hidden until the customer taps Show PIN.
function PinPanel({ order }: { order: CustomerOrder }) {
  const [shown, setShown] = useState(false);
  if (!order.pin) return null;
  return (
    <section className="wg-panel">
      <div className="wg-row">
        <span className="wg-strong">Handover PIN</span>
        <button className="wg-chip" onClick={() => setShown((s) => !s)}>{shown ? "Hide" : "Show PIN"}</button>
      </div>
      {shown ? <PinTiles pin={order.pin} /> : <p className="wg-muted">Tap Show PIN when the supplier is at your gate.</p>}
    </section>
  );
}

function CancelOrder({ order, busy, onCancel }: { order: CustomerOrder; busy: boolean; onCancel: (reason: string) => Promise<boolean> }) {
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  if (order.cancelReasons.length === 0) return null;
  if (!open) return <button className="wg-ghost" onClick={() => setOpen(true)}>Cancel request</button>;
  return (
    <section className="wg-panel">
      <label htmlFor="cancel-reason">Why are you cancelling?</label>
      <select id="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
        <option value="" disabled>Choose a reason</option>
        {order.cancelReasons.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
      </select>
      <p className="wg-muted">Your request is cancelled. Suppliers stop seeing it.</p>
      <button className="wg-danger" disabled={busy || !reason} onClick={() => onCancel(reason)}>Confirm cancellation</button>
      <button className="wg-ghost" onClick={() => setOpen(false)}>Keep my request</button>
    </section>
  );
}

function DeliveredPanel({
  order,
  busy,
  error,
  onConfirm,
  onRate,
  onDone,
}: {
  order: CustomerOrder;
  busy: boolean;
  error: React.ReactNode;
  onConfirm: (bags: number) => Promise<boolean>;
  onRate: (stars: number) => Promise<boolean>;
  onDone: () => Promise<boolean>;
}) {
  const [bags, setBags] = useState(order.bags);
  const [stars, setStars] = useState(0);
  const confirmed = order.bagsConfirmed != null;

  if (!confirmed) {
    return (
      <section className="wg-panel">
        <h1 className="wg-title">Delivered</h1>
        <p className="wg-lede">How many bags did you receive?</p>
        <BagStepper value={bags} onChange={setBags} min={0} max={order.bags} />
        {error}
        <button className="wg-primary" disabled={busy} onClick={() => onConfirm(bags)}>Confirm bags</button>
      </section>
    );
  }

  if (!order.rated) {
    return (
      <section className="wg-panel">
        <h1 className="wg-title">How was your delivery?</h1>
        <p className="wg-lede">You confirmed {order.bagsConfirmed} bags. Rate your supplier.</p>
        <div className="wg-stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} className="wg-star" disabled={busy} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setStars(n)}>{n <= stars ? "★" : "☆"}</button>
          ))}
        </div>
        {error}
        <button className="wg-primary" disabled={busy || stars === 0} onClick={() => onRate(stars)}>
          {busy ? "Sending…" : "Send rating"}
        </button>
      </section>
    );
  }

  return (
    <section className="wg-panel">
      <h1 className="wg-title">Thanks for rating</h1>
      <p className="wg-lede">Your rating helps other customers choose.</p>
      {error}
      <button className="wg-primary" disabled={busy} onClick={onDone}>Request again</button>
    </section>
  );
}
