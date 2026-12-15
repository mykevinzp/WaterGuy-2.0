"use client";
import { useState } from "react";
import { WaterLevel } from "@/components/Brand";
import { DEMO, LAST_ORDER, MIN_BAGS, PRICE_PER_BAG, fmtClock, fmtNaira, type DemoState } from "@/lib/mock";

const STATES: { key: DemoState; label: string }[] = [
  { key: "order", label: "Order" },
  { key: "waiting", label: "Waiting" },
  { key: "onTheWay", label: "On the way" },
  { key: "arrived", label: "Arrived" },
  { key: "delivered", label: "Delivered" },
];

// Fill level of the water indicator for each state (percent).
const LEVEL: Record<DemoState, number> = { order: 0, waiting: 10, onTheWay: 45, arrived: 80, delivered: 100 };

const HEAD: Record<Exclude<DemoState, "order">, { title: string; lede: string }> = {
  waiting: { title: "Finding a supplier", lede: "Requests go to suppliers nearby. A supplier has five minutes to accept." },
  onTheWay: { title: "On the way", lede: `${DEMO.supplier.company} is heading to your gate.` },
  arrived: { title: "Your supplier is here", lede: "Give the PIN only when the water is in your hands." },
  delivered: { title: "Delivered", lede: "Check the bags you received, then rate your supplier." },
};

export default function CustomerDemo({ address = DEMO.address, onSignOut, lastOrder = LAST_ORDER }: { address?: string; onSignOut?: () => void; lastOrder?: typeof LAST_ORDER | null }) {
  const [state, setState] = useState<DemoState>("order");
  const [bags, setBags] = useState(10);

  return (
    <div className="wg-app">
      <div className="wg-screen">
        <nav className="wg-preview" aria-label="Preview a screen">
          {STATES.map((s) => (
            <button key={s.key} aria-pressed={state === s.key} onClick={() => setState(s.key)}>
              {s.label}
            </button>
          ))}
        </nav>

        <header className="wg-brand">
          <img src="/logo.png" alt="Water Guy" className="wg-logo" />
          {onSignOut && <button className="wg-signout" onClick={onSignOut}>Sign out</button>}
        </header>

        {state === "order" ? (
          <OrderScreen bags={bags} setBags={setBags} address={address} lastOrder={lastOrder} onSend={() => setState("waiting")} />
        ) : (
          <>
            <div className="wg-hero">
              <WaterLevel pct={LEVEL[state]} />
              <div>
                <h1 className="wg-title">{HEAD[state].title}</h1>
                <p className="wg-lede">{HEAD[state].lede}</p>
              </div>
            </div>
            {state === "waiting" && <Waiting bags={bags} onCancel={() => setState("order")} />}
            {state === "onTheWay" && <OnTheWay />}
            {state === "arrived" && <Arrived />}
            {state === "delivered" && <Delivered bags={bags} onAgain={() => setState("order")} />}
          </>
        )}
      </div>
    </div>
  );
}

function OrderScreen({ bags, setBags, address, lastOrder, onSend }: { bags: number; setBags: (n: number) => void; address: string; lastOrder: typeof LAST_ORDER | null; onSend: () => void }) {
  const [landmark, setLandmark] = useState("");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const tooFew = bags < MIN_BAGS;
  const needLandmark = landmark.trim().length < 3;

  function send() {
    setTried(true);
    if (!tooFew && !needLandmark) onSend();
  }

  return (
    <>
      <h1 className="wg-title">Get water to your gate</h1>
      <p className="wg-lede">Order by the bag. Pay the supplier when the water arrives.</p>

      <section className="wg-panel">
        <p className="wg-muted">Delivering to</p>
        <p className="wg-strong">{address}</p>
      </section>

      {lastOrder ? (
        <section className="wg-panel wg-reorder">
          <div>
            <p className="wg-strong">Order {lastOrder.bags} bags again</p>
            <p className="wg-muted">{lastOrder.when} · {lastOrder.supplier}</p>
          </div>
          <button className="wg-chip" onClick={() => setBags(lastOrder.bags)}>Use {lastOrder.bags}</button>
        </section>
      ) : (
        <section className="wg-panel wg-empty">
          <p className="wg-strong">Your first order</p>
          <p className="wg-muted">Choose a bag count below. You pay the supplier when the water arrives.</p>
        </section>
      )}

      <section className="wg-panel" aria-labelledby="bags-title">
        <div className="wg-row">
          <h2 id="bags-title" className="wg-h2">Bags</h2>
          <span className="wg-muted">{fmtNaira(PRICE_PER_BAG)} a bag</span>
        </div>
        <div className="wg-stepper">
          <button className="wg-round" aria-label="Remove one bag" onClick={() => setBags(Math.max(0, bags - 1))}>−</button>
          <output className="wg-count" aria-live="polite">{bags}</output>
          <button className="wg-round" aria-label="Add one bag" onClick={() => setBags(Math.min(200, bags + 1))}>+</button>
        </div>
        <div className="wg-chips" role="group" aria-label="Quick amounts">
          {[5, 10, 20].map((n) => (
            <button key={n} className="wg-chip" aria-pressed={bags === n} onClick={() => setBags(n)}>
              {n} bags
            </button>
          ))}
        </div>
        {tooFew && <p className="wg-err">The minimum order is {MIN_BAGS} bags.</p>}
      </section>

      <section className="wg-panel">
        <label htmlFor="landmark">Nearest landmark</label>
        <input
          id="landmark"
          value={landmark}
          onChange={(e) => setLandmark(e.target.value)}
          placeholder="e.g. opposite the blue gate"
          aria-invalid={tried && needLandmark}
        />
        {tried && needLandmark && <p className="wg-err">Add a landmark so the supplier can find you.</p>}
        <label htmlFor="note">Gate or access note (optional)</label>
        <input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. call at the gate" />
      </section>

      <div className="wg-cta">
        <div className="wg-row">
          <span className="wg-muted">{bags} bags</span>
          <b className="wg-strong">{fmtNaira(bags * PRICE_PER_BAG)}</b>
        </div>
        <button className="wg-primary" onClick={send}>
          {tooFew ? "Choose at least 5 bags" : `Request ${bags} bags`}
        </button>
      </div>
    </>
  );
}

function Waiting({ bags, onCancel }: { bags: number; onCancel: () => void }) {
  return (
    <>
      <section className="wg-panel">
        <p className="wg-muted">Supplier accepts within</p>
        <p className="wg-big">{fmtClock(DEMO.acceptSec)}</p>
        <p className="wg-strong">{bags} bags · {fmtNaira(bags * PRICE_PER_BAG)}</p>
        <p className="wg-muted">{DEMO.landmark}</p>
      </section>
      <div className="wg-cta">
        <button className="wg-ghost" onClick={onCancel}>Cancel request</button>
      </div>
    </>
  );
}

function OnTheWay() {
  const [revealed, setRevealed] = useState(false);
  const s = DEMO.supplier;
  return (
    <>
      <section className="wg-panel">
        <p className="wg-muted">Arrives within</p>
        <p className="wg-big">{fmtClock(DEMO.arriveSec)}</p>
        <p className="wg-muted">If the supplier doesn't arrive in time, the order is cancelled.</p>
      </section>

      <section className="wg-panel">
        <p className="wg-strong">{s.name}</p>
        <p className="wg-muted">{s.company} · ★ {s.rating} ({s.ratings} ratings)</p>
        <div className="wg-contact">
          <a href={`tel:${s.phone.replace(/\s/g, "")}`}>Call</a>
          <a href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noopener">WhatsApp</a>
        </div>
      </section>

      <section className="wg-panel">
        <p className="wg-muted">Handover PIN</p>
        {revealed ? <PinTiles pin={DEMO.pin} /> : <p className="wg-strong">Hidden until the supplier arrives</p>}
        <button className="wg-ghost" onClick={() => setRevealed(!revealed)}>{revealed ? "Hide PIN" : "Show PIN"}</button>
      </section>
    </>
  );
}

function Arrived() {
  return (
    <>
      <section className="wg-panel">
        <p className="wg-muted">Handover time left</p>
        <p className="wg-big wg-warn-text">{fmtClock(DEMO.handoverSec)}</p>
        <p className="wg-muted">After this time, you or the supplier can cancel the order.</p>
      </section>

      <section className="wg-panel">
        <p className="wg-strong">Give this PIN to the supplier</p>
        <PinTiles pin={DEMO.pin} />
      </section>
    </>
  );
}

function Delivered({ bags, onAgain }: { bags: number; onAgain: () => void }) {
  const [received, setReceived] = useState(bags);
  const [stars, setStars] = useState(0);
  return (
    <>
      <section className="wg-panel">
        <div className="wg-row">
          <h2 className="wg-h2">Bags received</h2>
          <span className="wg-muted">Ordered {bags}</span>
        </div>
        <div className="wg-stepper">
          <button className="wg-round" aria-label="Fewer bags" onClick={() => setReceived(Math.max(0, received - 1))}>−</button>
          <output className="wg-count" aria-live="polite">{received}</output>
          <button className="wg-round" aria-label="More bags" onClick={() => setReceived(Math.min(200, received + 1))}>+</button>
        </div>
        <button className="wg-ghost">Confirm bags</button>
      </section>

      <section className="wg-panel">
        <p className="wg-strong">Rate {DEMO.supplier.company}</p>
        <div className="wg-stars" role="group" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} aria-label={`${n} star${n > 1 ? "s" : ""}`} aria-pressed={stars >= n} onClick={() => setStars(n)}>★</button>
          ))}
        </div>
      </section>

      <div className="wg-cta">
        <button className="wg-primary" onClick={onAgain}>Order again</button>
      </div>
    </>
  );
}

function PinTiles({ pin }: { pin: string }) {
  return (
    <div className="wg-pin" aria-label="Handover PIN">
      {pin.split("").map((d, i) => <span key={i}>{d}</span>)}
    </div>
  );
}


function Drop() {
  return (
    <svg width="20" height="24" viewBox="0 0 22 26" aria-hidden="true">
      <path d="M11 1C11 1 2 12.5 2 17a9 9 0 0 0 18 0C20 12.5 11 1 11 1z" fill="currentColor" />
    </svg>
  );
}
