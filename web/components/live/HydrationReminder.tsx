"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

const HOURS = [2, 3, 4, 6, 12];
const SCHEDULE = ["7:00 AM", "8:00 AM", "10:00 AM", "1:00 PM", "3:30 PM", "7:00 PM", "9:00 PM"];

// Header alarm icon: default schedule, a fixed interval, or off. A custom tooltip shows the current setting
// on tap, focus or hover and hides itself after 3 seconds.
export default function HydrationReminder({ hydrationHours, hydrationOff }: { hydrationHours?: number | null; hydrationOff?: boolean }) {
  const { sb } = useAccount();
  const [hours, setHours] = useState<string>(hydrationOff ? "off" : hydrationHours ? String(hydrationHours) : "default");
  const [note, setNote] = useState<string | null>(null);
  const [showTip, setShowTip] = useState(false);

  useEffect(() => {
    if (!showTip && !note) return;
    const t = setTimeout(() => { setShowTip(false); setNote(null); }, 3000);
    return () => clearTimeout(t);
  }, [showTip, note]);

  async function save(value: string) {
    setHours(value);
    setShowTip(false);
    const r = value === "default"
      ? await api.setHydrationDefault(sb)
      : await api.setHydrationReminder(sb, value === "off" ? null : Number(value));
    setNote(r.ok
      ? value === "off" ? "Drink-water reminders are off."
        : value === "default" ? "Using the default schedule."
        : `We will remind you every ${value} hours.`
      : r.error);
  }

  const label = hours === "off" ? "Off" : hours === "default" ? `Default schedule: ${SCHEDULE.join(", ")}` : `Every ${hours} hours`;
  const tip = `Drink-water reminder: ${label}`;
  const message = note ?? (showTip ? tip : null);

  return (
    <div className="wg-alarm">
      <span className="wg-bell-btn wg-alarm-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="13" r="7" />
          <path d="M12 9.5V13l2.5 1.5" />
          <path d="M5 3L2 6M22 6l-3-3" />
        </svg>
      </span>
      <select
        className="wg-alarm-select"
        aria-label={tip}
        value={hours}
        onFocus={() => setShowTip(true)}
        onBlur={() => setShowTip(false)}
        onMouseEnter={() => setShowTip(true)}
        onMouseLeave={() => setShowTip(false)}
        onChange={(e) => save(e.target.value)}
      >
        <option value="default">Default schedule (recommended)</option>
        <option value="off">Off</option>
        {HOURS.map((h) => <option key={h} value={h}>{h === 12 ? "Every 12 hours (two reminders a day)" : `Every ${h} hours`}</option>)}
      </select>
      {message && <p className="wg-alarm-note" role="status">{message}</p>}
    </div>
  );
}
