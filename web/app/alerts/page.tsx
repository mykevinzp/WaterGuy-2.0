"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useBusy } from "@/lib/busy";
import { api, type NotificationItem } from "@/lib/api";
import { ErrorPanel } from "@/components/Brand";
import { homeFor, useAccount } from "@/lib/useAccount";

// "5 min ago", "2 hours ago", "1 day ago", or the date for anything older than a week.
export function timeAgo(epochSeconds: number, now = Date.now()): string {
  const mins = Math.floor((now - epochSeconds * 1000) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return days === 1 ? "1 day ago" : `${days} days ago`;
  return new Date(epochSeconds * 1000).toLocaleDateString("en-NG", { day: "numeric", month: "short" });
}

// Full-screen alerts. Opening the page marks everything read; Clear removes read alerts.
// One simple line icon per alert kind, drawn in the app's accent colour.
export const ALERT_ICON: Record<string, string> = {
  ACCEPTED: "M5 12l4 4 10-10",
  DELIVERED: "M5 12l4 4 10-10",
  CANCELLED: "M6 6l12 12M18 6L6 18",
  ARRIVED: "M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z",
  EN_ROUTE: "M3 12h13M12 6l6 6-6 6",
  RELISTED: "M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2",
  HYDRATION: "M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z",
  REMINDER: "M12 7v5l3 2",
  DEFAULT: "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9",
};

export default function AlertsPage() {
  const router = useRouter();
  const { state, sb } = useAccount();
  useBusy(state.status === "loading");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [now, setNow] = useState(0); // set after mount, so prerendering never reads the clock

  const load = useCallback(async () => {
    setNow(Date.now());
    const r = await api.notifications(sb);
    if (!r.ok) return setLoadError(r.error);
    setLoadError(null);
    setItems(r.data.items);
    if (r.data.unread > 0) await api.markNotificationsRead(sb);
  }, [sb]);

  useEffect(() => {
    if (state.status === "signed-out") router.replace("/sign-in");
    if (state.status === "no-profile") router.replace("/sign-up");
    if (state.status === "ready") {
      const timer = window.setTimeout(() => { void load(); }, 0);
      if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
      return () => window.clearTimeout(timer);
    }
  }, [state, router, load]);

  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now());
      load();
    }, 10000);
    return () => clearInterval(t);
  }, [load]);

  async function clearRead() {
    const r = await api.clearReadNotifications(sb);
    if (r.ok) setItems((prev) => prev.filter((n) => !n.read));
  }

  if (state.status === "error") {
    return <div className="wg-app"><div className="wg-screen"><ErrorPanel message={state.error} onRetry={() => location.reload()} /></div></div>;
  }
  if (state.status !== "ready") {
    return <div className="wg-app"><div className="wg-screen"><p className="wg-muted">Loading…</p></div></div>;
  }

  const back = homeFor(state.profile.role);
  const hasRead = items.some((n) => n.read);

  return (
    <div className="wg-app">
      <div className="wg-screen">
        <header className="wg-alerts-head">
          <Link href={back} className="wg-bell-btn" aria-label="Back">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5M11 6l-6 6 6 6" />
            </svg>
          </Link>
          <h1 className="wg-alerts-title">Notifications</h1>
          <button className="wg-bell-clear" onClick={clearRead} disabled={!hasRead}>Clear</button>
        </header>

        {loadError && <p className="wg-err">{loadError}</p>}
        {items.length === 0 && !loadError && <p className="wg-muted">No notifications yet.</p>}

        <ul className="wg-alerts-list">
          {items.map((n) => (
            <li key={n.id} className={n.read ? "wg-alert" : "wg-alert wg-alert-new"}>
              <span className="wg-alert-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={ALERT_ICON[n.kind] ?? ALERT_ICON.DEFAULT} />
                </svg>
              </span>
              <div className="wg-alert-body">
                <div className="wg-alert-head">
                  <p className="wg-alert-title">{n.title}</p>
                  <time className="wg-alert-time">{timeAgo(n.at, now)}</time>
                </div>
                {n.body && <p className="wg-alert-text">{n.body}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
