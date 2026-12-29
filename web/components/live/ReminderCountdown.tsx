"use client";

import { useNow } from "@/components/live/common";
import type { NextReminder } from "@/lib/api";

// Counts down to the next buy-water reminder. The reminder itself is sent by the server.
function remaining(ms: number) {
  const mins = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `${d} day${d === 1 ? "" : "s"} ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}

export default function ReminderCountdown({ next }: { next?: NextReminder | null }) {
  const now = useNow();
  if (!next) return null;

  const at = Date.parse(next.at);
  const left = at - now * 1000;
  const when = new Date(at).toLocaleTimeString("en-NG", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  });
  const title = next.kind === "running_low" ? "Running low on water soon" : "Time to order water";

  return (
    <section className="wg-panel wg-countdown" aria-label="Next water reminder">
      <p className="wg-countdown-title">{title}</p>
      <p className="wg-countdown-time">{left > 0 ? `In ${remaining(left)}` : "Sending now"}</p>
      <p className="wg-mut">Reminder at {when}</p>
    </section>
  );
}
