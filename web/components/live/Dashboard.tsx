"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useBusy } from "@/lib/busy";
import { api, type Dashboard as DashboardData } from "@/lib/api";
import { fmtNaira } from "@/lib/format";
import { useAccount } from "@/lib/useAccount";

// Totals and last 7 days for a customer (bought) or supplier (sold). Refreshes every 30 seconds.
export function Dashboard({ role }: { role: "customer" | "supplier" }) {
  const { sb } = useAccount();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useBusy(!data && !error);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const r = await api.dashboard(sb);
      if (!active) return;
      if (r.ok) {
        setData(r.data);
        setError(null);
      } else {
        setError(r.error);
      }
    };
    load();
    const t = setInterval(load, 30000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [sb]);

  if (error && !data) return <p className="wg-err">Dashboard unavailable: {error}</p>;
  if (!data) return null;

  const isSupplier = role === "supplier";
  const week = data.days.reduce((a, d) => ({ bags: a.bags + d.bags, amount: a.amount + d.amount }), { bags: 0, amount: 0 });
  const maxBags = Math.max(1, ...data.days.map((d) => d.bags));
  const today = data.days[data.days.length - 1]; // the 7-day series ends today
  const weekday = (day: string) =>
    new Date(`${day}T12:00:00`).toLocaleDateString("en-NG", { weekday: "short" });

  return (
    <section className="wg-panel">
      <h2 className="wg-section">{isSupplier ? "Your sales" : "Request history"}</h2>
      {isSupplier && today && (
        <p className="wg-today">Today: {today.bags} bags · {fmtNaira(today.amount)}</p>
      )}
      <div className="wg-metrics">
        <Metric label={isSupplier ? "Bags sold" : "Bags bought"} value={data.total.bags} />
        <Metric label={isSupplier ? "Received" : "Spent"} value={fmtNaira(data.total.amount)} />
        <Metric label="Deliveries" value={data.total.orders} />
        <Metric label="Last 7 days" value={`${week.bags} bags · ${fmtNaira(week.amount)}`} />
      </div>

      <details className="wg-history-more">
      <summary>Bags per day, last 7 days</summary>
      <div className="wg-bars" role="img" aria-label="Bags per day for the last 7 days">
        {data.days.map((d) => (
          <div key={d.day} className={d.bags === 0 ? "wg-bar wg-bar-empty" : "wg-bar"}
               title={`${d.day}: ${d.bags} bags, ${fmtNaira(d.amount)}`}>
            <div className="wg-bar-fill" style={{ height: `${(d.bags / maxBags) * 100}%` }} />
            <span className="wg-bar-label">{weekday(d.day)}</span>
          </div>
        ))}
      </div>
      </details>
      {data.total.orders === 0 && (
        <div style={{ marginTop: 12 }}>
          <p className="wg-muted">{isSupplier ? "No completed deliveries yet. Accepted requests show up here." : "No completed requests yet. Your deliveries will appear here."}</p>
          {!isSupplier && <Link className="wg-ghost" href="/customer" style={{ display: "inline-flex", marginTop: 8 }}>Request water</Link>}
        </div>
      )}
    </section>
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
