"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

// Header bell. Shows the unread count and opens the full-screen alerts page.
// Polls every 10 seconds; a new alert also shows as a browser notification, if the person allowed it.
export default function NotificationBell() {
  const { sb } = useAccount();
  const [unread, setUnread] = useState(0);
  const seen = useRef<Set<number> | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const r = await api.notifications(sb);
      if (!active || !r.ok) return;
      setUnread(r.data.unread);
      // First load only records what exists; later loads announce anything new.
      const ids = new Set(r.data.items.map((n) => n.id));
      if (seen.current) {
        const fresh = r.data.items.filter((n) => !seen.current!.has(n.id) && !n.read);
        if ("Notification" in window && Notification.permission === "granted") {
          fresh.forEach((n) => new Notification(n.title, { body: n.body }));
        }
      }
      seen.current = ids;
    };
    load();
    const t = setInterval(load, 10000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [sb]);

  return (
    <Link
      href="/alerts"
      className="wg-bell-btn"
      aria-label={unread > 0 ? `Alerts, ${unread} unread` : "Alerts"}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {unread > 0 && <span className="wg-bell-dot">{unread > 9 ? "9+" : unread}</span>}
    </Link>
  );
}
