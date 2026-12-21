"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import AccountPanel from "@/components/live/AccountPanel";
import Terms from "@/components/Terms";

type View = "menu" | "account" | "terms";

// Side menu (hamburger). Holds account settings, FAQ, terms and privacy, support and sign out.
export default function AppMenu({ onSignOut, role }: { onSignOut: () => void; role: "customer" | "supplier" }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("menu");

  function close() {
    setOpen(false);
    setView("menu");
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setView("menu");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const title = view === "account" ? "Account settings" : view === "terms" ? "Terms and privacy" : "Menu";

  return (
    <>
      <button className="wg-bell-btn" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M3 6h18M3 12h18M3 18h18" />
        </svg>
      </button>

      {open && <div className="wg-drawer-scrim" onClick={close} aria-hidden="true" />}

      <aside className={`wg-drawer${open ? " wg-drawer-open" : ""}`} aria-hidden={!open} aria-label="Side menu">
        <div className="wg-drawer-head">
          <strong>{title}</strong>
          {view === "menu" ? (
            <button className="wg-bell-close" aria-label="Close menu" onClick={close}>×</button>
          ) : (
            <button className="wg-bell-close" aria-label="Back to menu" onClick={() => setView("menu")}>←</button>
          )}
        </div>

        <div className="wg-drawer-body">
          {view === "menu" && (
            <>
            <nav className="wg-drawer-list">
              <Link href="/history" onClick={close}>{role === "supplier" ? "Sales history" : "Order history"}</Link>
              <button onClick={() => setView("account")}>Account settings</button>
              <Link href="/faq" onClick={close}>FAQ</Link>
              <button onClick={() => setView("terms")}>Terms and privacy</button>
              <a href="mailto:support@waterguy.example">Support</a>
            </nav>
            </>
          )}
          {view === "account" && <AccountPanel />}
          {view === "terms" && <Terms />}
        </div>

        <div className="wg-drawer-foot">
          <button className="wg-ghost" onClick={onSignOut}>Sign out</button>
        </div>
      </aside>
    </>
  );
}
