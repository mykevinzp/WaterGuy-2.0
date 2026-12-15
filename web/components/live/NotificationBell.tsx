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
      <button className="wg-bell-btn" aria-expanded={open} onClick={toggle}>
        Alerts{unread > 0 && <span className="wg-badge">{unread}</span>}
      </button>
      {open && (
        <div className="wg-panel wg-bell-list">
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
