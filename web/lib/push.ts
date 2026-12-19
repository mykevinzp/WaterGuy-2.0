"use client";
import { initializeApp, getApps } from "firebase/app";
import { getMessaging, getToken, isSupported } from "firebase/messaging";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

export function pushConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
    && firebaseConfig.messagingSenderId && vapidKey);
}

// Asks for permission, gets this browser's FCM token. Returns the token, or a reason it cannot be used.
export async function getPushToken(): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  if (!pushConfigured()) return { ok: false, error: "Alerts are not set up yet." };
  if (!(await isSupported()) || !("serviceWorker" in navigator) || !("Notification" in window)) {
    return { ok: false, error: "This browser cannot receive alerts. On iPhone, add the app to your Home Screen first." };
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return { ok: false, error: "Allow notifications in your browser settings to get alerts." };
  }
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  // Register the worker here: the customer page does not register it, so waiting for "ready" would hang.
  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  try {
    const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: registration });
    if (!token) return { ok: false, error: "Could not get an alert token. Try again." };
    return { ok: true, token };
  } catch {
    return { ok: false, error: "Could not turn on alerts in this browser." };
  }
}

// Silent refresh on app open. Only runs when the browser already allows notifications; never prompts.
export async function refreshPushToken(): Promise<string | null> {
  if (!pushConfigured() || typeof Notification === "undefined" || Notification.permission !== "granted") return null;
  if (!(await isSupported()) || !("serviceWorker" in navigator)) return null;
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  try {
    return (await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: registration })) || null;
  } catch {
    return null;
  }
}
