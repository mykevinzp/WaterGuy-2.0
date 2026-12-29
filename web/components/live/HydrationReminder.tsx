"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { feedback } from "@/lib/feedback";
import { useAccount } from "@/lib/useAccount";
import Sheet from "@/components/Sheet";

const HOURS = [2, 3, 4, 6, 12];
const SCHEDULE = ["7:00 AM", "8:00 AM", "10:00 AM", "1:00 PM", "3:30 PM", "7:00 PM", "9:00 PM"];

type Option = { value: string; label: string; hint?: string };
const OPTIONS: Option[] = [
  { value: "default", label: "Default schedule", hint: `Recommended: ${SCHEDULE.join(", ")}` },
  { value: "off", label: "Off" },
  ...HOURS.map((h): Option => ({
    value: String(h),
    label: h === 12 ? "Every 12 hours" : `Every ${h} hours`,
    hint: h === 12 ? "Two reminders a day" : undefined,
  })),
];

// Header alarm in the water card. Tapping it opens a bottom sheet with the reminder options.
export default function HydrationReminder({ hydrationHours, hydrationOff }: { hydrationHours?: number | null; hydrationOff?: boolean }) {
  const { sb } = useAccount();
  const [hours, setHours] = useState<string>(hydrationOff ? "off" : hydrationHours ? String(hydrationHours) : "default");
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 3000);
    return () => clearTimeout(t);
  }, [note]);

  async function save(value: string) {
    setOpen(false);
    setHours(value);
    const r = value === "default"
      ? await api.setHydrationDefault(sb)
      : await api.setHydrationReminder(sb, value === "off" ? null : Number(value));
    if (r.ok) feedback();
    setNote(r.ok
      ? value === "off" ? "Reminders are off."
        : value === "default" ? "Using the default schedule."
        : `We will remind you every ${value} hours.`
      : r.error);
  }

  const current = OPTIONS.find((o) => o.value === hours) ?? OPTIONS[0];

  return (
    <div className="wg-alarm">
      <button
        type="button"
        className="wg-bell-btn wg-alarm-btn"
        aria-label={`Drink-water reminder: ${current.label}. Change`}
        onClick={() => setOpen(true)}
      >
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="13" r="7" />
          <path d="M12 9.5V13l2.5 1.5" />
          <path d="M5 3L2 6M22 6l-3-3" />
        </svg>
      </button>
      <Sheet open={open} title="Drink-water reminder" onClose={() => setOpen(false)}>
        <div role="group" aria-label="Reminder options">
          {OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              className="wg-sheet-option"
              aria-pressed={hours === o.value}
              onClick={() => save(o.value)}
            >
              <span>
                {o.label}
                {o.hint && <span className="wg-sheet-hint">{o.hint}</span>}
              </span>
              {hours === o.value && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      </Sheet>
      {note && <p className="wg-alarm-note" role="status">{note}</p>}
    </div>
  );
}
