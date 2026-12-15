"use client";
import { useState } from "react";
import { DEMO, PRICE_PER_BAG, TODAY, fmtClock, fmtNaira } from "@/lib/mock";

type Screen = "requests" | "trip" | "handover" | "done" | "today";

const TABS: { key: Screen; label: string }[] = [
  { key: "requests", label: "Requests" },
  { key: "trip", label: "Trip" },
  { key: "handover", label: "Handover" },
  { key: "done", label: "Done" },
  { key: "today", label: "Today" },
];

type Request = {
  id: string;
  area: string;
  landmark: string;
  km: number;
  bags: number;
  customer: string;
  acceptSec: number;
};

// Sample requests. Customers show a first name and initial until a supplier accepts.
const REQUESTS: Request[] = [
  { id: "r1", area: "Lekki Phase 1", landmark: "Opposite the blue gate", km: 2, bags: 10, customer: "Ngozi A.", acceptSec: 4 * 60 + 12 },
  { id: "r2", area: "Ajah", landmark: "Behind the mosque on Abraham Adesanya", km: 6, bags: 5, customer: "Emeka O.", acceptSec: 2 * 60 + 40 },
  { id: "r3", area: "Victoria Island", landmark: "Next to the pharmacy", km: 9, bags: 20, customer: "Kemi S.", acceptSec: 60 + 5 },
];

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];

export default function SupplierDemo({ onSignOut }: { onSignOut?: () => void } = {}) {
  const [screen, setScreen] = useState<Screen>("requests");
  const [online, setOnline] = useState(true);
  const [job, setJob] = useState<Request>(REQUESTS[0]);
  const [open, setOpen] = useState<Request[]>(REQUESTS);
  const [pin, setPin] = useState("");
  const [triesLeft, setTriesLeft] = useState(3);
  const [pinError, setPinError] = useState<string | null>(null);

  function accept(r: Request) {
    setJob(r);
    setOpen((list) => list.filter((x) => x.id !== r.id));
    setScreen("trip");
  }

  function press(k: string) {
    if (triesLeft === 0) return;
    if (k === "⌫") return setPin(pin.slice(0, -1));
    if (pin.length >= 6) return;
    const next = pin + k;
    setPin(next);
    setPinError(null);
    if (next.length === 6) checkPin(next);
  }

  function checkPin(value: string) {
    if (value === DEMO.pin) {
      setScreen("done");
      setPin("");
      setTriesLeft(3);
      return;
    }
    const left = triesLeft - 1;
    setTriesLeft(left);
    setPin("");
    setPinError(left > 0
      ? `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.`
      : "PIN locked. Ask the customer to check the PIN in their app.");
  }

  return (
    <div className="wg-app">
      <div className="wg-screen">
        <nav className="wg-preview" aria-label="Preview a screen">
          {TABS.map((t) => (
            <button key={t.key} aria-pressed={screen === t.key} onClick={() => setScreen(t.key)}>
              {t.label}
            </button>
          ))}
        </nav>

        <header className="wg-brand">
          <img src="/logo.png" alt="Water Guy" className="wg-logo" />
          {onSignOut && <button className="wg-signout" onClick={onSignOut}>Sign out</button>}
        </header>

        {screen === "requests" && (
          <>
            <h1 className="wg-title">Requests near you</h1>
            <section className="wg-panel wg-today">
              <div>
                <p className="wg-muted">Today</p>
                <p className="wg-strong">{TODAY.deliveries} deliveries · {TODAY.bags} bags</p>
              </div>
              <span className="wg-h2">{fmtNaira(TODAY.cash)}</span>
            </section>
            <button className={online ? "wg-status wg-status-on" : "wg-status"} aria-pressed={online} onClick={() => setOnline(!online)}>
              {online ? "You are online. Tap to go offline." : "You are offline. Tap to go online."}
            </button>
            {online && open.length === 0 && (
              <section className="wg-panel wg-empty">
                <p className="wg-strong">No requests nearby</p>
                <p className="wg-muted">Stay online. New requests appear here as soon as customers nearby place them.</p>
              </section>
            )}
            {online ? (
              [...open].sort((a, b) => a.km - b.km).map((r) => (
                <section className="wg-panel" key={r.id}>
                  <div className="wg-row">
                    <p className="wg-strong">{r.area}</p>
                    <span className="wg-muted">{r.km} km away</span>
                  </div>
                  <p className="wg-muted">{r.landmark}</p>
                  <div className="wg-row" style={{ marginTop: 12 }}>
                    <span className="wg-h2">{r.bags} bags</span>
                    <span className="wg-strong">{fmtNaira(r.bags * PRICE_PER_BAG)}</span>
                  </div>
                  <p className="wg-muted">{r.customer} · accept within {fmtClock(r.acceptSec)}</p>
                  <button className="wg-primary" style={{ marginTop: 12 }} onClick={() => accept(r)}>
                    Accept {r.bags} bags
                  </button>
                </section>
              ))
            ) : (
              <section className="wg-panel">
                <p className="wg-muted">Requests are hidden while you are offline.</p>
              </section>
            )}
          </>
        )}

        {screen === "trip" && (
          <>
            <h1 className="wg-title">Deliver {job.bags} bags</h1>
            <p className="wg-lede">Head to the customer. Ask for the PIN when you arrive.</p>
            <section className="wg-panel">
              <p className="wg-muted">Full address (shown after you accept)</p>
              <p className="wg-strong">{DEMO.address}</p>
              <p className="wg-muted">Landmark: {job.landmark}</p>
              <p className="wg-muted">Customer: {job.customer}</p>
              <div className="wg-row" style={{ marginTop: 12 }}>
                <span className="wg-muted">Collect in cash</span>
                <span className="wg-strong">{fmtNaira(job.bags * PRICE_PER_BAG)}</span>
              </div>
            </section>
            <section className="wg-panel">
              <p className="wg-muted">Customer phone (shown after you accept)</p>
              <div className="wg-stack">
                <a className="wg-link-btn" href={`tel:${DEMO.supplier.phone.replace(/\s/g, "")}`}>Call customer</a>
                <a className="wg-link-btn wg-link-btn-alt" href={`https://wa.me/${DEMO.supplier.whatsapp}`}>WhatsApp customer</a>
              </div>
            </section>
            <button className="wg-primary" style={{ marginTop: 14 }} onClick={() => setScreen("handover")}>
              I have arrived
            </button>
            <button className="wg-ghost" onClick={() => setScreen("requests")}>Cancel this trip</button>
          </>
        )}

        {screen === "handover" && (
          <>
            <h1 className="wg-title">Enter the handover PIN</h1>
            <p className="wg-lede">Ask the customer for the 6-digit PIN shown in their app.</p>
            <section className="wg-panel">
              <div className="wg-pin" aria-label="PIN entered so far">
                {Array.from({ length: 6 }).map((_, i) => (
                  <span key={i} className={pin[i] ? "" : "wg-pin-empty"}>{pin[i] ?? "·"}</span>
                ))}
              </div>
              {pinError && <p className="wg-err">{pinError}</p>}
              <div className="wg-keypad">
                {KEYS.map((k, i) =>
                  k === "" ? <div key={i} /> : (
                    <button key={i} className="wg-key" onClick={() => press(k)} disabled={triesLeft === 0}
                            aria-label={k === "⌫" ? "Delete last digit" : k}>
                      {k}
                    </button>
                  ),
                )}
              </div>
            </section>
            <p className="wg-muted">Wrong PINs are counted. After 3 wrong tries the PIN is locked.</p>
          </>
        )}

        {screen === "done" && (
          <>
            <h1 className="wg-title">Delivered</h1>
            <p className="wg-lede">The PIN matched. The customer will confirm the bags and rate you.</p>
            <section className="wg-panel">
              <div className="wg-row">
                <span className="wg-muted">Bags handed over</span>
                <span className="wg-strong">{job.bags}</span>
              </div>
              <div className="wg-row" style={{ marginTop: 8 }}>
                <span className="wg-muted">Collect in cash</span>
                <span className="wg-strong">{fmtNaira(job.bags * PRICE_PER_BAG)}</span>
              </div>
              <p className="wg-muted" style={{ marginTop: 10 }}>Payment is not in the app. Collect the cash directly.</p>
            </section>
            <button className="wg-primary" style={{ marginTop: 14 }} onClick={() => setScreen("requests")}>
              Back to requests
            </button>
          </>
        )}

        {screen === "today" && (
          <>
            <h1 className="wg-title">Today</h1>
            <section className="wg-panel">
              <div className="wg-row"><span className="wg-muted">Deliveries</span><span className="wg-strong">{TODAY.deliveries}</span></div>
              <div className="wg-row" style={{ marginTop: 8 }}><span className="wg-muted">Bags delivered</span><span className="wg-strong">{TODAY.bags}</span></div>
              <div className="wg-row" style={{ marginTop: 8 }}><span className="wg-muted">Cash collected</span><span className="wg-strong">{fmtNaira(TODAY.cash)}</span></div>
            </section>
            <section className="wg-panel">
              <div className="wg-row">
                <span className="wg-muted">Your rating</span>
                <span className="wg-strong">★ {DEMO.supplier.rating} ({DEMO.supplier.ratings} ratings)</span>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function Drop() {
  return (
    <svg width="22" height="26" viewBox="0 0 24 28" aria-hidden="true">
      <path d="M12 1 C12 1 2 13 2 19 a10 10 0 0 0 20 0 C22 13 12 1 12 1Z" fill="currentColor" />
    </svg>
  );
}
