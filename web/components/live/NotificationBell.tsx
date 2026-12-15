"use client";
import { useCallback, useEffect, useState } from "react";
import { api, type NotificationItem } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

// Header button with an unread count. Polls every 10 seconds; opening it marks items read.
export default function NotificationBell() {
  const { sb } = useAccount();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);

  const load = useCallback(async () => {
    const r = await api.notifications(sb);
    if (r.ok) {
      setUnread(r.data.unread);
      setItems(r.data.items);
    }
  }, [sb]);

  useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      await api.markNotificationsRead(sb);
      setUnread(0);
    }
  }

  return (
    <div className="wg-bell">
      <button
        className="wg-bell-btn"
        aria-label={unread > 0 ? `Alerts, ${unread} unread` : "Alerts"}
        aria-expanded={open}
        onClick={toggle}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && <span className="wg-bell-dot">{unread}</span>}
      </button>
      {open && (
        <div className="wg-panel wg-bell-list">
          <div className="wg-bell-head">
            <strong>Alerts</strong>
            <button className="wg-bell-close" aria-label="Close alerts" onClick={() => setOpen(false)}>
              ×
            </button>
          </div>
          {items.length === 0 && <p className="wg-muted">No alerts yet.</p>}
          {items.map((n) => (
            <div key={n.id} className="wg-bell-item">
              <p className="wg-strong">{n.title}</p>
              {n.body && <p className="wg-muted">{n.body}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
