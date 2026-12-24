"use client";
import { useCallback, useEffect, useState } from "react";
import { api, type WaterStats } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

// Yes, then count: asks "Did you drink water today?" until the first drink, then shows a bottle that fills
// with each +1 tap. Target is 3 drinks a day; the streak counts consecutive days at target.
export default function WaterTracker() {
  const { sb } = useAccount();
  const [stats, setStats] = useState<WaterStats | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);

  const load = useCallback(async () => {
    const r = await api.waterStats(sb);
    if (r.ok) setStats(r.data);
    else setError(r.error);
  }, [sb]);

  useEffect(() => {
    // Mount-only read; setState runs after the await, not synchronously in the effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function drink() {
    setBusy(true);
    setError(null);
    const r = await api.logDrink(sb);
    if (!r.ok) setError(r.error);
    await load();
    setBusy(false);
  }

  if (!stats) return null;

  // Before the first drink today, ask the yes/no question (unless declined this visit).
  if (stats.today === 0) {
    if (declined) return null;
    return (
      <section className="wg-card wg-water" aria-label="Water check">
        <h2 className="wg-water-title">Did you drink water today?</h2>
        <p className="wg-muted">Tap yes to start your count. Aim for 3 drinks a day.</p>
        <div className="wg-water-actions">
          <button type="button" className="wg-water-primary" onClick={drink} disabled={busy}>Yes</button>
          <button type="button" className="wg-btn-outline" onClick={() => setDeclined(true)} disabled={busy}>No</button>
        </div>
        {error && <p role="alert" className="wg-muted">{error}</p>}
      </section>
    );
  }

  const filled = Math.min(stats.today, stats.target) / stats.target;
  const fillH = 80 * filled;
  const met = stats.today >= stats.target;

  return (
    <section className="wg-card wg-water" aria-label="Water progress">
      <div className="wg-water-row">
        <svg width="48" height="96" viewBox="0 0 48 96" aria-hidden="true">
          <rect x="14" y="0" width="20" height="8" rx="3" className="wg-bottle-cap" />
          <rect x="6" y="8" width="36" height="88" rx="10" className="wg-bottle-body" />
          <rect x="10" y={96 - 8 - fillH} width="28" height={fillH} rx="6" className="wg-bottle-fill" />
        </svg>
        <div className="wg-water-info">
          <p className="wg-water-count">{stats.today} of {stats.target} drinks today{met ? " ✓" : ""}</p>
          <p className="wg-muted">Streak: {stats.streak} {stats.streak === 1 ? "day" : "days"}</p>
          <p className="wg-muted">{stats.metThisWeek} of 7 days met this week</p>
        </div>
      </div>
      <div className="wg-water-week" aria-label="Last 7 days">
        {stats.week.map((d) => (
          <span key={d.day} className={d.met ? "wg-water-dot wg-water-dot-met" : "wg-water-dot"} title={`${d.day}: ${d.drinks}`}>
            {DAY_LETTERS[new Date(d.day + "T00:00:00Z").getUTCDay()]}
          </span>
        ))}
      </div>
      <button type="button" className="wg-water-primary" onClick={drink} disabled={busy}>+1 drink</button>
      {error && <p role="alert" className="wg-muted">{error}</p>}
    </section>
  );
}
