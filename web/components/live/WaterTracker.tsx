"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, type WaterStats } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

const DAY_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];
// The bottle fills across a full day's range (6 to 10 drinks is the usual guidance). It keeps filling past the
// 3-drink goal, which is marked on the bottle.
const BOTTLE_MAX = 8;
const CONFETTI_COLORS = ["#1d4f6e", "#3fd68a", "#f2b84b", "#e76f51", "#9b8ec4"];
const CONFETTI = Array.from({ length: 28 }, (_, i) => i);

type Celebration = { title: string; body: string };

// Yes, then count: asks "Did you drink water today?" until the first drink, then shows a bottle that fills
// with each +1 tap. The target of 3 drinks is there to encourage regular drinking. Reaching it celebrates,
// and a streak milestone adds a longer congratulation.
export default function WaterTracker() {
  const { sb } = useAccount();
  const [stats, setStats] = useState<WaterStats | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);
  const [celebration, setCelebration] = useState<Celebration | null>(null);

  const load = useCallback(async () => {
    const r = await api.waterStats(sb);
    if (r.ok) {
      setStats(r.data);
      return r.data;
    }
    setError(r.error);
    return null;
  }, [sb]);

  useEffect(() => {
    // Mount-only read; setState runs after the await, not synchronously in the effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Clear the celebration after a few seconds.
  useEffect(() => {
    if (!celebration) return;
    const t = setTimeout(() => setCelebration(null), 5000);
    return () => clearTimeout(t);
  }, [celebration]);

  async function drink() {
    setBusy(true);
    setError(null);
    const r = await api.logDrink(sb);
    if (!r.ok) {
      setError(r.error);
      setBusy(false);
      return;
    }
    const fresh = await load();
    // Celebrate only on the drink that reaches the target, not on every extra drink after it.
    if (fresh && r.data === fresh.target) {
      setCelebration(
        STREAK_MILESTONES.includes(fresh.streak)
          ? { title: `Goal met. ${fresh.streak}-day streak!`, body: "Congratulations. Keep the streak going tomorrow." }
          : { title: "Goal met today!", body: "3 drinks logged. Well done, keep it up." }
      );
    }
    setBusy(false);
  }

  if (!stats) return null;

  // Before the first drink today, ask the yes/no question (unless declined this visit).
  if (stats.today === 0) {
    if (declined) return null;
    return (
      <section className="wg-panel wg-water" aria-label="Water check">
        <h2 className="wg-water-title">Did you drink water today?</h2>
        <p className="wg-muted">Tap yes to start your count. Aim for 3 drinks a day.</p>
        <div className="wg-water-actions">
          <button type="button" className="wg-primary" onClick={drink} disabled={busy}>Yes</button>
          <button type="button" className="wg-btn-outline" onClick={() => setDeclined(true)} disabled={busy}>No</button>
        </div>
        {error && <p role="alert" className="wg-muted">{error}</p>}
      </section>
    );
  }

  const fillH = 80 * (Math.min(stats.today, BOTTLE_MAX) / BOTTLE_MAX);
  const goalY = 96 - 8 - 80 * (stats.target / BOTTLE_MAX);
  const met = stats.today >= stats.target;

  return (
    <section className="wg-panel wg-water" aria-label="Water progress">
      {celebration && (
        <div className="wg-water-celebrate" role="status">
          <div className="wg-confetti" aria-hidden="true">
            {CONFETTI.map((i) => (
              <span
                key={i}
                style={{
                  left: `${(i * 37) % 100}%`,
                  animationDelay: `${(i % 6) * 0.12}s`,
                  background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                }}
              />
            ))}
          </div>
          <p className="wg-water-title">{celebration.title}</p>
          <p className="wg-muted">{celebration.body}</p>
        </div>
      )}
      <div className="wg-water-row">
        <svg width="48" height="96" viewBox="0 0 48 96" aria-hidden="true">
          <rect x="14" y="0" width="20" height="8" rx="3" className="wg-bottle-cap" />
          <rect x="6" y="8" width="36" height="88" rx="10" className="wg-bottle-body" />
          <rect x="10" y={96 - 8 - fillH} width="28" height={fillH} rx="6" className="wg-bottle-fill" />
          <line x1="6" x2="42" y1={goalY} y2={goalY} className="wg-bottle-goal" />
        </svg>
        <div className="wg-water-info">
          <p className="wg-water-count">{stats.today} {stats.today === 1 ? "drink" : "drinks"} today{met ? " ✓ goal met" : ` · goal ${stats.target}`}</p>
          <p className="wg-muted">Streak: {stats.streak} {stats.streak === 1 ? "day" : "days"}</p>
          <p className="wg-muted">{stats.metThisWeek} of 7 days met this week</p>
        </div>
      </div>
      <div className="wg-water-week" aria-label="Last 7 days">
        {/* The server returns the last 7 Lagos days in order, so the last entry is today. */}
        {stats.week.map((d, i) => {
          const isToday = i === stats.week.length - 1;
          const cls = ["wg-water-dot", d.met ? "wg-water-dot-met" : "", isToday ? "wg-water-dot-today" : ""].join(" ").trim();
          return (
            <span
              key={d.day}
              className={cls}
              aria-current={isToday ? "date" : undefined}
              title={`${d.day}: ${d.drinks} ${d.drinks === 1 ? "drink" : "drinks"}${isToday ? " (today)" : ""}`}
            >
              {DAY_LABELS[new Date(d.day + "T00:00:00Z").getUTCDay()]}
            </span>
          );
        })}
      </div>
      <p className="wg-muted wg-water-legend">Filled: goal met · Outlined: today</p>
      <button type="button" className="wg-primary" onClick={drink} disabled={busy}>+1 drink</button>
      <Link href="/water" className="wg-ghost wg-linkbtn">Water details</Link>
      {error && <p role="alert" className="wg-muted">{error}</p>}
    </section>
  );
}
