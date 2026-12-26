"use client";

import { useEffect, useRef } from "react";

// Calls `load` now and then every `ms`, while the tab is visible.
// `key` restarts the loop (for example when the signed-in client changes).
// Overlapping calls are skipped, and the loop stops on unmount.
export function usePoll(load: (isActive: () => boolean) => Promise<void>, ms: number, key: unknown) {
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    let active = true;
    let inFlight = false;
    const tick = () => {
      if (!active || inFlight || document.visibilityState !== "visible") return;
      inFlight = true;
      void loadRef.current(() => active).finally(() => {
        inFlight = false;
      });
    };
    tick();
    const t = setInterval(tick, ms);
    document.addEventListener("visibilitychange", tick);
    return () => {
      active = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [ms, key]);
}
