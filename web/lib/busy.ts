"use client";
import { useEffect, useSyncExternalStore } from "react";

// Counts the screens that are loading signed-in data. The app shows one splash while the count is above zero.
let count = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Pass true while something is loading. It counts from the first true until the value turns false or the screen unmounts.
export function useBusy(busy: boolean) {
  useEffect(() => {
    if (!busy) return;
    count += 1;
    emit();
    return () => {
      count -= 1;
      emit();
    };
  }, [busy]);
}

export function useIsBusy() {
  return useSyncExternalStore(subscribe, () => count > 0, () => false);
}
