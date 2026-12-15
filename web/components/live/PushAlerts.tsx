"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { getPushToken, pushConfigured } from "@/lib/push";
import { useAccount } from "@/lib/useAccount";

// Menu card: turns on alerts that arrive even when the app is closed.
export default function PushAlerts() {
  const { sb } = useAccount();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [isIOS] = useState(() => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent));
  const [installed] = useState(() => typeof window !== "undefined" && (
    window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true));

  async function turnOn() {
    setBusy(true);
    setError(null);
    setStatus(null);
    const t = await getPushToken();
    if (!t.ok) {
      setError(t.error);
      setBusy(false);
      return;
    }
    const r = await api.savePushToken(sb, t.token);
    if (r.ok) setStatus("Alerts are on. You will get them even when the app is closed.");
    else setError(r.error);
    setBusy(false);
  }

  if (!pushConfigured()) return null;

  return (
    <section className="wg-panel">
      <strong>Alerts when the app is closed</strong>
      {isIOS && !installed ? (
        <p className="wg-muted wg-hint">
          On iPhone, tap Share in Safari, then “Add to Home Screen”. Open the app from there, then turn on alerts.
        </p>
      ) : (
        <button className="wg-btn-outline" onClick={turnOn} disabled={busy}>
          {busy ? "Turning on…" : "Turn on alerts"}
        </button>
      )}
      {status && <p className="wg-muted">{status}</p>}
      {error && <p className="wg-err">{error}</p>}
    </section>
  );
}
