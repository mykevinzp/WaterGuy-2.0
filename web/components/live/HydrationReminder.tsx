"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

const HOURS = [2, 3, 4, 6, 12];
const SCHEDULE = ["7:00 AM", "8:00 AM", "10:00 AM", "1:00 PM", "3:30 PM", "7:00 PM", "9:00 PM"];

// Visible card on the customer screen: default schedule, a fixed interval, or off.
export default function HydrationReminder({ hydrationHours, hydrationOff }: { hydrationHours?: number | null; hydrationOff?: boolean }) {
  const { sb } = useAccount();
  const [hours, setHours] = useState<string>(hydrationOff ? "off" : hydrationHours ? String(hydrationHours) : "default");
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(value: string) {
    setHours(value);
    setError(null);
    setSaved(null);
    const r = value === "default"
      ? await api.setHydrationDefault(sb)
      : await api.setHydrationReminder(sb, value === "off" ? null : Number(value));
    if (r.ok) setSaved(value === "off" ? "Drink-water reminders are off." : value === "default" ? "Using the default schedule." : `We will remind you every ${value} hours.`);
    else setError(r.error);
  }

  return (
    <section className="wg-panel wg-reminder">
      <label htmlFor="hydration">Drink-water reminder</label>
      <select id="hydration" value={hours} onChange={(e) => save(e.target.value)}>
        <option value="default">Default schedule (recommended)</option>
        <option value="off">Off</option>
        {HOURS.map((h) => <option key={h} value={h}>Every {h} hours</option>)}
      </select>
      {hours === "default" && <p className="wg-muted">Reminders at {SCHEDULE.join(", ")}.</p>}
      {saved && <p className="wg-muted">{saved}</p>}
      {error && <p className="wg-err">{error}</p>}
    </section>
  );
}
