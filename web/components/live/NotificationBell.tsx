"use client";
import { useEffect, useRef, useState } from "react";
import { timeAgo, ALERT_ICON } from "@/app/alerts/page";
import Sheet from "@/components/Sheet";
import { api, type NotificationItem } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

// Header bell. Shows the unread count; tapping it opens the notifications as a bottom sheet.
// Polls every 10 seconds; a new alert also shows as a browser notification, if the person allowed it.
export default function NotificationBell() {
  const { sb } = useAccount();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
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

  // Opening the sheet loads the list and marks everything read.
  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      if (!active) return;
      setNow(Date.now());
      const r = await api.notifications(sb);
      if (!active) return;
      if (!r.ok) return setSheetError(r.error);
      setSheetError(null);
      setItems(r.data.items);
      if (r.data.unread > 0) {
        await api.markNotificationsRead(sb);
        if (active) setUnread(0);
      }
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, sb]);

  async function clearRead() {
    const r = await api.clearReadNotifications(sb);
    if (r.ok) setItems((prev) => prev.filter((n) => !n.read));
  }

  return (
    <>
      <button
        type="button"
        className="wg-bell-btn"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        onClick={() => setOpen(true)}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && <span className="wg-bell-dot">{unread > 9 ? "9+" : unread}</span>}
      </button>
      <Sheet open={open} title="Notifications" hideClose onClose={() => setOpen(false)}>
        <div className="wg-sheet-top">
          <span className="wg-muted">{items.length === 0 ? "No notifications yet." : ""}</span>
          <button type="button" className="wg-bell-clear" onClick={clearRead} disabled={!items.some((n) => n.read)}>Clear read</button>
        </div>
        {sheetError && <p className="wg-err">{sheetError}</p>}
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
      </Sheet>
    </>
  );
}
