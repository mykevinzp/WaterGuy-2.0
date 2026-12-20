"use client";
import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

// Install button for the home screen. Chrome and Edge show a button; iPhone shows the steps instead.
export default function InstallApp() {
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(true);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    // Keeps the page installable: the service worker is registered on every visit.
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    // Reads the device once on mount; these values never change while the page is open.
    /* eslint-disable react-hooks/set-state-in-effect */
    setInstalled(standalone);
    setIsIOS(/iPhone|iPad|iPod/.test(navigator.userAgent));
    /* eslint-enable react-hooks/set-state-in-effect */

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallEvent);
    };
    const onInstalled = () => { setInstalled(true); setInstallEvent(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;

  if (installEvent) {
    return (
      <button className="wg-btn-outline wg-install" onClick={async () => {
        await installEvent.prompt();
        await installEvent.userChoice;
        setInstallEvent(null);
      }}>
        Install Water Guy app
      </button>
    );
  }

  if (isIOS) {
    return (
      <p className="wg-muted wg-hint wg-install-note">
        To install: tap the Share button in Safari, then “Add to Home Screen”.
      </p>
    );
  }

  return null;
}
