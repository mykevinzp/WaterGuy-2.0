"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { getPushToken, pushConfigured, refreshPushToken } from "@/lib/push";
import { useAccount } from "@/lib/useAccount";

const DISMISS_KEY = "wg-push-prompt-dismissed";

// Shown on the main screen until this browser has alerts on, or the person picks "Not now".
export default function PushPrompt() {
  const { sb } = useAccount();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [iosNotInstalled, setIosNotInstalled] = useState(false);

  // Every app open: if this browser already allows alerts, keep its token saved, with no prompt.
  useEffect(() => {
    let cancelled = false;
    refreshPushToken().then((token) => {
      if (token && !cancelled) api.savePushToken(sb, token);
    });
    return () => { cancelled = true; };
  }, [sb]);

  useEffect(() => {
    if (!pushConfigured() || !("Notification" in window)) return;
    // Only ask while the browser has not decided yet. "denied" cannot be re-asked from the page.
    if (Notification.permission !== "default") return;
    try {
      if (localStorage.getItem(DISMISS_KEY)) return;
    } catch {
      // Storage blocked: still show the prompt.
    }
    const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const installed = window.matchMedia("(display-mode: standalone)").matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    // Decides once on mount whether to show the prompt; it does not depend on later renders.
    /* eslint-disable react-hooks/set-state-in-effect */
    setIosNotInstalled(isIOS && !installed);
    setShow(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  function notNow() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore: the prompt will simply come back next visit.
    }
    setShow(false);
  }

  async function turnOn() {
    setBusy(true);
    setError(null);
    const t = await getPushToken();
    if (!t.ok) {
      setError(t.error);
      setBusy(false);
      return;
    }
    const r = await api.savePushToken(sb, t.token);
    setBusy(false);
    if (r.ok) setShow(false);
    else setError(r.error);
  }

  if (!show) return null;

  return (
    <section className="wg-panel wg-push-prompt">
      <strong>Get alerts when the app is closed</strong>
      {iosNotInstalled ? (
        <p className="wg-muted wg-hint">
          On iPhone, tap Share in Safari, then “Add to Home Screen”. Open the app from there to turn on alerts.
        </p>
      ) : (
        <p className="wg-muted">Orders, deliveries and drink-water reminders reach you even when the app is closed.</p>
      )}
      {!iosNotInstalled && (
        <div className="wg-push-actions">
          <button className="wg-btn-outline" onClick={turnOn} disabled={busy}>
            {busy ? "Turning on…" : "Turn on alerts"}
          </button>
          <button className="wg-ghost" onClick={notNow} disabled={busy}>Not now</button>
        </div>
      )}
      {iosNotInstalled && <button className="wg-ghost" onClick={notNow}>Not now</button>}
      {error && <p className="wg-err">{error}</p>}
    </section>
  );
}
