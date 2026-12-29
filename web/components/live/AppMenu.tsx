"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { feedbackOn, onFeedbackChange, setFeedbackOn } from "@/lib/feedback";
import AccountPanel from "@/components/live/AccountPanel";
import CustomerRating from "@/components/live/CustomerRating";
import Terms from "@/components/Terms";
import type { Profile } from "@/lib/api";

type View = "menu" | "account" | "terms";

const ICON = {
  history: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7" /><path d="M12 17h.01" /></>,
  doc: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></>,
};

function Icon({ name }: { name: keyof typeof ICON }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON[name]}
    </svg>
  );
}

function Chevron() {
  return (
    <svg className="wg-menu-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

// Side menu (hamburger). Account settings, history, FAQ, terms, support and sign out.
export default function AppMenu({ onSignOut, role, profile }: { onSignOut: () => void; role: "customer" | "supplier"; profile: Pick<Profile, "fullName"> & { email?: string | null } }) {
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
        <div className="wg-glass-inner wg-drawer-inner">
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
              <div className="wg-menu-head">
                <span className="wg-menu-avatar"><Image src="/intro-icon.png" alt="" width={56} height={56} /></span>
                <div>
                  <p className="wg-menu-name">Water Guy</p>
                  <p className="wg-muted">{role === "supplier" ? "Supplier account" : "Customer account"}</p>
                </div>
              </div>
              {role === "customer" && <div className="wg-menu-rating"><CustomerRating /></div>}
              <nav className="wg-menu-list">
                <Link href="/history" className="wg-menu-row" onClick={close}>
                  <Icon name="history" />{role === "supplier" ? "Sales history" : "Request history"}<Chevron />
                </Link>
                <button className="wg-menu-row" onClick={() => setView("account")}>
                  <Icon name="user" />Account settings<Chevron />
                </button>
                <Link href="/faq" className="wg-menu-row" onClick={close}>
                  <Icon name="help" />FAQ<Chevron />
                </Link>
                <button className="wg-menu-row" onClick={() => setView("terms")}>
                  <Icon name="doc" />Terms and privacy<Chevron />
                </button>
                <a className="wg-menu-row" href="mailto:support@waterguy.example">
                  <Icon name="mail" />Support<Chevron />
                </a>
                <button className="wg-menu-row wg-menu-danger" onClick={onSignOut}>
                  <Icon name="logout" />Sign out
                </button>
              </nav>
              <div className="wg-menu-settings" aria-label="Feedback settings">
                <p className="wg-menu-settings-title">Sound and haptics</p>
                <FeedbackSwitch kind="sound" label="Sound" />
                <FeedbackSwitch kind="haptic" label="Haptic (vibration)" />
              </div>
              <p className="wg-menu-version">V 1.0.0</p>
            </>
          )}
          {view === "account" && <AccountPanel profile={profile} />}
          {view === "terms" && <Terms />}
        </div>
              </div>
      </aside>
    </>
  );
}

// On/off switch for one feedback kind. The choice is kept on this device.
function FeedbackSwitch({ kind, label }: { kind: "sound" | "haptic"; label: string }) {
  // Server and first render show "on"; the stored value is read after hydration.
  const on = useSyncExternalStore(onFeedbackChange, () => feedbackOn(kind), () => true);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="wg-menu-switch"
      onClick={() => setFeedbackOn(kind, !on)}
    >
      <span>{label}</span>
      <span className="wg-switch-track" data-on={on} aria-hidden="true"><span className="wg-switch-knob" /></span>
    </button>
  );
}
