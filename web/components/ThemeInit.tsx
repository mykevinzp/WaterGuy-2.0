"use client";
import { useLayoutEffect } from "react";

// Applies the saved theme before the first paint, once the page has loaded.
export default function ThemeInit() {
  useLayoutEffect(() => {
    try {
      const t = localStorage.getItem("wg-theme");
      if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
    } catch {
      // Storage can be blocked. The system setting applies instead.
    }
  }, []);
  return null;
}
