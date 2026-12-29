"use client";
import Link from "next/link";
import { feedback } from "@/lib/feedback";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, type WaterStats } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";
import { usePoll } from "@/lib/usePoll";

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
export default function WaterTracker({
  reminder,
  onStats,
}: {
  reminder?: ReactNode;
  onStats?: (s: WaterStats) => void;
}) {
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
      onStats?.(r.data);
      // A running "Not yet" snooze, or a "Yes" since the last prompt, keeps the prompt hidden on any device.
      setDeclined(Boolean(r.data.promptAnswered || (r.data.snoozedUntil && Date.parse(r.data.snoozedUntil) > Date.now())));
      return r.data;
    }
    setError(r.error);
    return null;
  }, [sb, onStats]);

  // Re-reads every minute while visible, so the prompt returns when the next reminder resets it.
  usePoll(async () => {
    await load();
  }, 60000, sb);


  // Clear the celebration after a few seconds.
  useEffect(() => {
    if (!celebration) return;
    const t = setTimeout(() => setCelebration(null), 5000);
    return () => clearTimeout(t);
  }, [celebration]);

  // "Not yet": hide the prompt and ask the server to remind again in 15 minutes.
  // The card hides even if the request fails.
  function snooze() {
    setDeclined(true);
    void api.snoozeHydration(sb);
  }

  // Returns true when the drink was logged.
  async function drink(): Promise<boolean> {
    setBusy(true);
    setError(null);
    const r = await api.logDrink(sb);
    if (!r.ok) {
      setError(r.error);
      setBusy(false);
      return false;
    }
    const fresh = await load();
    // Celebrate only on the drink that reaches the target, not on every extra drink after it.
    // Every drink at or above the minimum celebrates; the first one that reaches it gets the goal message.
    if (fresh && fresh.today >= fresh.target) {
      setCelebration(
        STREAK_MILESTONES.includes(fresh.streak) && fresh.today === fresh.target
          ? { title: `Goal met. ${fresh.streak}-day streak!`, body: "Congratulations. Keep the streak going tomorrow." }
          : fresh.today === fresh.target
            ? { title: "Goal met today!", body: `${fresh.target} drinks logged. Well done, keep it up.` }
            : { title: `${fresh.today} drinks today!`, body: "Extra water is great. Keep it up." }
      );
    }
    setBusy(false);
    feedback();
    return true;
  }

  if (!stats) return null;

  const fillH = 80 * (Math.min(stats.today, BOTTLE_MAX) / BOTTLE_MAX);
  const goalY = 96 - 8 - 80 * (stats.target / BOTTLE_MAX);
  const met = stats.today >= stats.target;

  // Drink-reminder alarm sits at the top of the card, next to the drinks it counts.
  const reminderRow = reminder ? (
    <div className="wg-water-reminder">
      <span className="wg-strong">Set reminder:</span>
      {reminder}
    </div>
  ) : null;

  return (
    <section className="wg-panel wg-glass wg-water" aria-label="Water progress">
      <div className="wg-glass-inner">
      <div className="wg-water-head">
        <h2 className="wg-water-head-title">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2.5C8 8 5.5 11.5 5.5 14.8a6.5 6.5 0 0 0 13 0C18.5 11.5 16 8 12 2.5z" fill="var(--wg-water)" />
          </svg>
          Drink water
        </h2>
        <p className="wg-muted">Streak: {stats.streak} {stats.streak === 1 ? "day" : "days"}</p>
        <Link href="/water" className="wg-ghost wg-linkbtn">Water details</Link>
      </div>
      {!declined && (
        <div className="wg-alert wg-alert-new wg-water-prompt">
          <span className="wg-alert-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z" />
            </svg>
          </span>
          <div className="wg-alert-body">
            <p className="wg-alert-title">Did you drink water?</p>
            <p className="wg-alert-text">
              {stats.today === 0 ? "Tap yes to start your count. Aim for 3 drinks a day." : `You have ${stats.today} today. Tap yes to add one more.`}
            </p>
            <div className="wg-water-actions">
              <button type="button" className="wg-water-yes" disabled={busy} onClick={() => drink().then((ok) => { if (ok) setDeclined(true); })}>Yes</button>
              <button type="button" className="wg-btn-outline" onClick={snooze} disabled={busy}>Not yet</button>
            </div>
          </div>
        </div>
      )}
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
        <svg width="28" height="56" viewBox="0 0 48 96" aria-hidden="true">
          <rect x="14" y="0" width="20" height="8" rx="3" className="wg-bottle-cap" />
          <rect x="6" y="8" width="36" height="88" rx="10" className="wg-bottle-body" />
          <rect x="10" y={96 - 8 - fillH} width="28" height={fillH} rx="6" className="wg-bottle-fill" />
          <line x1="6" x2="42" y1={goalY} y2={goalY} className="wg-bottle-goal" />
        </svg>
        <div className="wg-water-info">
          <div className="wg-water-topline">
            <p className="wg-water-count">{stats.today}/{BOTTLE_MAX} drinks today{met ? " ✓" : ""}</p>
            {reminderRow}
          </div>
        </div>
      </div>
      {/* Last 7 Lagos days, oldest first, so the last entry is today. Met = check, partial = water level, today = count. */}
      <div className="wg-water-week" aria-label="Last 7 days">
        {stats.week.map((d, i) => {
          const isToday = i === stats.week.length - 1;
          const state = d.met ? "met" : d.drinks > 0 ? "partial" : "empty";
          const fillPct = Math.min(d.drinks / stats.target, 1) * 100;
          return (
            <div key={d.day} className="wg-tile-wrap">
              <span
                className={`wg-tile wg-tile-${state}${isToday ? " wg-tile-today" : ""}`}
                aria-current={isToday ? "date" : undefined}
                title={`${d.day}: ${d.drinks} ${d.drinks === 1 ? "drink" : "drinks"}${isToday ? " (today)" : ""}`}
              >
                {state !== "empty" && <i className="wg-tile-fill" style={{ height: `${state === "met" ? 100 : fillPct}%` }} />}
                {isToday ? (
                  <b className="wg-tile-num">{d.drinks}</b>
                ) : d.met ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : null}
              </span>
              <span className="wg-tile-day">{DAY_LABELS[new Date(d.day + "T00:00:00Z").getUTCDay()]}</span>
            </div>
          );
        })}
      </div>
      {error && <p role="alert" className="wg-muted">{error}</p>}
      </div>
    </section>
  );
}
