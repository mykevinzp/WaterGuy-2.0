"use client";
import { useCallback, useEffect, useState } from "react";
import { api, type RateableOrder } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

// Supplier panel: rate customers after a delivery. Ratings are final; the window closes 7 days after delivery.
export default function RateCustomers() {
  const { sb } = useAccount();
  const [orders, setOrders] = useState<RateableOrder[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await api.rateableOrders(sb);
    if (r.ok) setOrders(r.data);
  }, [sb]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  function open(id: string | null) {
    setOpenId(id);
    setStars(0);
    setComment("");
    setError(null);
    setDone(null);
  }

  async function save(orderId: string) {
    setBusy(true);
    setError(null);
    const r = await api.rateCustomer(sb, orderId, stars, comment.trim());
    setBusy(false);
    if (r.ok) {
      setDone("Thanks. Your rating is saved.");
      open(null);
      load();
    } else {
      setError(r.error);
    }
  }

  if (orders.length === 0 && !done) return null;

  return (
    <section className="wg-panel">
      <h1 className="wg-title">Rate your customers</h1>
      <p className="wg-lede">Rate each delivery within 7 days. Ratings can’t be changed once sent.</p>
      {done && <p className="wg-lede">{done}</p>}

      {orders.map((o) => (
        <div key={o.id}>
          <button className="wg-ghost" onClick={() => open(openId === o.id ? null : o.id)}>
            {o.bags} bags · delivered {new Date(o.endedAt * 1000).toLocaleDateString()}
          </button>

          {openId === o.id && (
            <>
              <div className="wg-stars">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    className="wg-star"
                    disabled={busy}
                    aria-label={`${n} star${n > 1 ? "s" : ""}`}
                    onClick={() => setStars(n)}
                  >
                    {n <= stars ? "★" : "☆"}
                  </button>
                ))}
              </div>
              <textarea
                value={comment}
                maxLength={200}
                placeholder="Optional note (200 characters max)"
                onChange={(e) => setComment(e.target.value)}
                style={{ width: "100%", minHeight: 72, marginTop: 8 }}
              />
              {error && <p className="wg-err">{error}</p>}
              <button className="wg-primary" disabled={busy || stars === 0} onClick={() => save(o.id)}>
                {busy ? "Sending…" : "Send rating"}
              </button>
            </>
          )}
        </div>
      ))}
    </section>
  );
}
