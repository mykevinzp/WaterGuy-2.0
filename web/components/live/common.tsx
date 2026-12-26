"use client";
import { useEffect, useState } from "react";
import { fmtClock } from "@/lib/format";

// Current time in whole seconds, refreshed every second for countdowns.
export function useNow(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

// Countdown to a server deadline (epoch seconds). Shows the time left, or a fallback text when it has passed.
export function Countdown({ until, now, expiredText }: { until: number | null; now: number; expiredText: string }) {
  if (until == null) return null;
  const left = until - now;
  if (left <= 0) return <span className="wg-muted">{expiredText}</span>;
  return <span className="wg-strong">{fmtClock(left)}</span>;
}

// Six boxes showing the handover PIN. Empty boxes show a dot.
export function PinTiles({ pin }: { pin: string }) {
  return (
    <div className="wg-pin" aria-label="Handover PIN">
      {Array.from({ length: 6 }).map((_, i) => (
        <span key={i}>{pin[i] ?? "·"}</span>
      ))}
    </div>
  );
}

// Keypad for entering the customer's PIN. Calls onDigit with a digit, or onDelete.
export function Keypad({ onDigit, onDelete, disabled }: { onDigit: (d: string) => void; onDelete: () => void; disabled?: boolean }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];
  return (
    <div className="wg-keypad">
      {keys.map((k, i) =>
        k === "" ? <div key={i} /> : (
          <button
            key={i}
            className="wg-key"
            disabled={disabled}
            aria-label={k === "⌫" ? "Delete last digit" : k}
            onClick={() => (k === "⌫" ? onDelete() : onDigit(k))}
          >
            {k}
          </button>
        ),
      )}
    </div>
  );
}

// Bag count with minus and plus. Clamped to the allowed range.
export function BagStepper({ value, onChange, min, max }: { value: number; onChange: (n: number) => void; min: number; max: number }) {
  return (
    <div className="wg-stepper">
      <button className="wg-round" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="Fewer bags">−</button>
      <span className="wg-stepper-value" aria-live="polite">{value}</span>
      <button className="wg-round" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="More bags">+</button>
    </div>
  );
}
