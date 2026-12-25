"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useBusy } from "@/lib/busy";
import { ErrorPanel } from "@/components/Brand";
import { api, type WaterStats } from "@/lib/api";
import { homeFor, useAccount } from "@/lib/useAccount";

const dayLabel = (day: string) => new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });

// Customer water report: today's count, streak and the last 7 and 30 days. Reached from "Water details" on the home screen.
export default function WaterPage() {
  const router = useRouter();
  const { state, sb } = useAccount();
  useBusy(state.status === "loading");
  const [stats, setStats] = useState<WaterStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  useBusy(!stats && !error);
  const [busy, setBusy] = useState(false);

  const ready = state.status === "ready" && state.profile.role === "customer";

  const load = useCallback(async () => {
    const r = await api.waterStats(sb);
    if (r.ok) setStats(r.data);
    else setError(r.error);
  }, [sb]);

  useEffect(() => {
    if (state.status === "signed-out") router.replace("/sign-in");
    if (state.status === "no-profile") router.replace("/sign-up");
    if (state.status === "ready" && state.profile.role !== "customer") router.replace(homeFor(state.profile.role));
  }, [state, router]);

  useEffect(() => {
    if (!ready) return;
    // Mount-only read; setState runs after the await, not synchronously in the effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [ready, load]);

  async function drink() {
    setBusy(true);
    setError(null);
    const r = await api.logDrink(sb);
    if (r.ok) await load();
    else setError(r.error);
    setBusy(false);
  }

  if (state.status === "error") {
    return (
      <div className="wg-app"><div className="wg-screen">
        <ErrorPanel message={state.error} onRetry={() => location.reload()} />
      </div></div>
    );
  }
  if (!ready || !stats) {
    return (
      <div className="wg-app"><div className="wg-screen">
        {error ? <p role="alert" className="wg-muted">{error}</p> : <p className="wg-muted">Loading…</p>}
      </div></div>
    );
  }

  const top = Math.max(stats.target, ...stats.week.map((d) => d.drinks), 1);
  const met = stats.today >= stats.target;

  return (
    <div className="wg-app">
      <div className="wg-screen">
        <header className="wg-history-head">
          <Link href="/" className="wg-ghost wg-back">← Back</Link>
        </header>
        <h1 className="wg-title">Water tracker</h1>

        <section className="wg-panel">
          <p className="wg-water-count">{stats.today} of {stats.target} drinks today{met ? " ✓" : ""}</p>
          <p className="wg-muted">{met ? "Goal met for today." : `${stats.target - stats.today} more to reach your goal.`}</p>
          <button type="button" className="wg-primary" onClick={drink} disabled={busy}>+1 drink</button>
        </section>

        <section className="wg-panel">
          <div className="wg-row">
            <span className="wg-strong">Streak</span>
            <span className="wg-muted">{stats.streak} {stats.streak === 1 ? "day" : "days"}</span>
          </div>
          <div className="wg-row">
            <span className="wg-strong">This week</span>
            <span className="wg-muted">{stats.metThisWeek} of 7 days met</span>
          </div>
          <div className="wg-row">
            <span className="wg-strong">Last 30 days</span>
            <span className="wg-muted">{stats.metThisMonth} of 30 days met</span>
          </div>
        </section>

        <section className="wg-panel">
          <p className="wg-strong">Last 7 days</p>
          <div className="wg-bars" role="img" aria-label="Drinks per day for the last 7 days">
            {stats.week.map((d) => (
              <div key={d.day} className={d.drinks === 0 ? "wg-bar wg-bar-empty" : "wg-bar"}>
                <div className="wg-bar-fill" style={{ height: `${(d.drinks / top) * 100}%` }} />
                <span className="wg-bar-label">{dayLabel(d.day)}</span>
              </div>
            ))}
          </div>
          <p className="wg-muted">Target is {stats.target} drinks a day. A day at or above the target counts as met. The streak counts back from yesterday until today reaches the target.</p>
        </section>

        {error && <p role="alert" className="wg-muted">{error}</p>}
      </div>
    </div>
  );
}
