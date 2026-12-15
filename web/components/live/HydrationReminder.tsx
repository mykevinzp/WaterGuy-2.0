"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

const HOURS = [2, 3, 4, 6, 12];

// Visible card on the customer screen: drink-water reminder interval, or off.
export default function HydrationReminder({ hydrationHours }: { hydrationHours?: number | null }) {
  const { sb } = useAccount();
  const [hours, setHours] = useState<string>(hydrationHours ? String(hydrationHours) : "off");
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(value: string) {
    setHours(value);
    setError(null);
    setSaved(null);
    const r = await api.setHydrationReminder(sb, value === "off" ? null : Number(value));
    if (r.ok) setSaved(value === "off" ? "Drink-water reminders are off." : `We will remind you every ${value} hours.`);
    else setError(r.error);
  }

  return (
    <section className="wg-panel wg-reminder">
      <label htmlFor="hydration">Drink-water reminder</label>
      <select id="hydration" value={hours} onChange={(e) => save(e.target.value)}>
        <option value="off">Off</option>
        {HOURS.map((h) => <option key={h} value={h}>Every {h} hours</option>)}
      </select>
      {saved && <p className="wg-muted">{saved}</p>}
      {error && <p className="wg-err">{error}</p>}
    </section>
  );
}
