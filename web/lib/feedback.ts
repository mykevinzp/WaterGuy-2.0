"use client";

// Short haptic and sound cue for a finished action. Silent where the device or browser has neither,
// and sound can be turned off by setting localStorage "wg-sound" to "off".
let ctx: AudioContext | null = null;

// Preferences are stored on this device: "wg-sound" and "wg-haptic" are "off" when switched off.
export function feedbackOn(kind: "sound" | "haptic"): boolean {
  try {
    return localStorage.getItem(kind === "sound" ? "wg-sound" : "wg-haptic") !== "off";
  } catch {
    return true;
  }
}

export function setFeedbackOn(kind: "sound" | "haptic", on: boolean) {
  try {
    localStorage.setItem(kind === "sound" ? "wg-sound" : "wg-haptic", on ? "on" : "off");
  } catch { /* storage unavailable: the choice lasts for this visit only */ }
  window.dispatchEvent(new Event("wg-feedback"));
}

// Calls back whenever a feedback setting changes, in this tab or another one.
export function onFeedbackChange(callback: () => void): () => void {
  window.addEventListener("wg-feedback", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("wg-feedback", callback);
    window.removeEventListener("storage", callback);
  };
}

function ensureContext(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

// Browsers only allow audio after a user gesture, so the context is created on the first tap.
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", () => { try { ensureContext(); } catch { /* unsupported */ } }, { once: true, passive: true });
}

export function feedback() {
  if (typeof window === "undefined") return;
  try {
    if (feedbackOn("haptic") && "vibrate" in navigator) navigator.vibrate([12, 40, 18]);
  } catch { /* unsupported */ }
  try {
    if (!feedbackOn("sound")) return;
    const audio = ensureContext();
    if (!audio) return;
    if (audio.state === "suspended") void audio.resume();
    const t = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(1320, t + 0.12);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  } catch { /* unsupported */ }
}
