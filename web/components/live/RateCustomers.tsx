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

  async function save(orderId: string) {
    setBusy(true);
    setError(null);
    const r = await api.rateCustomer(sb, orderId, stars, comment.trim());
    setBusy(false);
    if (r.ok) {
      setDone("Thanks. Your rating is saved.");
      setOpenId(null);
      setStars(0);
      setComment("");
      load();
    } else {
      setError(r.error);
    }
  }

  if (orders.length === 0) return null;

  return (
    <section className="wg-panel">
      <strong>Rate your customers</strong>
      <p className="wg-muted wg-hint">Rate each delivery within 7 days. Ratings can’t be changed once sent.</p>
      {orders.map((o) => (
        <div key={o.id} className="wg-rate-row">
          <button className="wg-ghost" onClick={() => { setOpenId(openId === o.id ? null : o.id); setStars(0); setComment(""); setError(null); }}>
            {o.bags} bags · delivered {new Date(o.endedAt * 1000).toLocaleDateString()}
          </button>
          {openId === o.id && (
            <div>
              <div className="wg-push-actions">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} className="wg-ghost" aria-label={`${n} stars`} onClick={() => setStars(n)}>
                    {n <= stars ? "★" : "☆"}
                  </button>
                ))}
              </div>
              <textarea
                value={comment}
                maxLength={200}
                placeholder="Optional note (200 characters max)"
                onChange={(e) => setComment(e.target.value)}
              />
              <button className="wg-btn-outline" disabled={busy || stars === 0} onClick={() => save(o.id)}>
                {busy ? "Saving…" : "Send rating"}
              </button>
            </div>
          )}
        </div>
      ))}
      {done && <p className="wg-muted">{done}</p>}
      {error && <p className="wg-err">{error}</p>}
    </section>
  );
}
