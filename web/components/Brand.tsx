"use client";
import ThemeToggle from "@/components/ThemeToggle";
import InstallApp from "@/components/InstallApp";
import Link from "next/link";
import { useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";

export function Drop() {
  return (
    <svg width="22" height="26" viewBox="0 0 24 28" aria-hidden="true">
      <path d="M12 1 C12 1 2 13 2 19 a10 10 0 0 0 20 0 C22 13 12 1 12 1Z" fill="currentColor" />
    </svg>
  );
}

// The drop shape used by the water-level indicator. viewBox 100 x 120.
const DROP = "M50 4 C50 4 12 52 12 82 A38 38 0 0 0 88 82 C88 52 50 4 50 4Z";

// The one memorable element: a water droplet that fills to a level. Rises once on load.
export function WaterLevel({ pct, size = "sm", label }: { pct: number; size?: "sm" | "lg"; label?: string }) {
  const [shown, setShown] = useState(0);
  const clipId = useId();
  useEffect(() => {
    const t = setTimeout(() => setShown(pct), 120);
    return () => clearTimeout(t);
  }, [pct]);
  // Water sits at the bottom of the drop: move the layer up by the unfilled share.
  const lift = 120 - (120 * shown) / 100;
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  // Decorative drops (no label) refill on a loop. Progress drops with a label stay still.
  const loop = !label;
  const cls = [size === "lg" ? "wg-drop wg-drop-lg" : "wg-drop", loop ? "wg-drop-loop" : ""].join(" ").trim();
  return (
    <div className={cls} style={{ "--lift": `${lift}px` } as CSSProperties} {...a11y}>
      <svg viewBox="0 0 100 120" aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <path d={DROP} />
          </clipPath>
        </defs>
        <path d={DROP} className="wg-drop-body" />
        <g clipPath={`url(#${clipId})`}>
          <rect x="0" y="0" width="100" height="120" className="wg-drop-water" style={{ transform: `translateY(${lift}px)` }} />
        </g>
        <path d={DROP} className="wg-drop-edge" />
      </svg>
    </div>
  );
}

// Shared frame for account and information screens: logo band, then a white sheet that rises over it.
export function Shell({ children, showFaq = true, accent, auth = false }: { children: ReactNode; showFaq?: boolean; accent?: "supplier"; auth?: boolean }) {
  const cls = ["wg-app", accent === "supplier" && "wg-supplier", auth && "wg-auth"].filter(Boolean).join(" ");
  return (
    <div className={cls}>
      <div className="wg-welcome">
        <div className="wg-band">
          <Image src="/logo.png" width={768} height={512} alt="Water Guy" className="wg-band-logo" />
          {!auth && <ThemeToggle />}
        </div>
        <div className="wg-sheet">
          {children}
          {showFaq && <p className="wg-muted wg-foot"><Link href="/faq">Questions? Read the FAQ</Link></p>}
          <InstallApp />
        </div>
      </div>
    </div>
  );
}

// Error state: says what went wrong and offers a way forward.
export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <section className="wg-panel wg-error-panel" role="alert">
      <p className="wg-strong">Something went wrong</p>
      <p className="wg-muted">{message}</p>
      {onRetry && <button className="wg-primary" onClick={onRetry}>Try again</button>}
    </section>
  );
}
