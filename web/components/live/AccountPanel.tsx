"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { passphraseProblem } from "@/lib/password";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const HOURS = [2, 3, 4, 6, 12];

// Account settings: drink-water reminders (customers) and account deletion (customers and suppliers).
export default function AccountPanel({ role, hydrationHours }: { role: "customer" | "supplier"; hydrationHours?: number | null }) {
  const router = useRouter();
  const sb = useMemo(() => createSupabaseBrowserClient(), []);
  const [hours, setHours] = useState<string>(hydrationHours ? String(hydrationHours) : "off");
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [passphraseSaved, setPassphraseSaved] = useState<string | null>(null);

  async function savePassphrase() {
    setError(null);
    setPassphraseSaved(null);
    const problem = passphraseProblem(passphrase);
    if (problem) return setError(problem);
    const r = await api.setRecoveryPassphrase(sb, passphrase.trim());
    if (r.ok) {
      setPassphrase("");
      setPassphraseSaved("Recovery passphrase saved.");
    } else setError(r.error);
  }

  async function saveHydration(value: string) {
    setHours(value);
    setError(null);
    setSaved(null);
    const r = await api.setHydrationReminder(sb, value === "off" ? null : Number(value));
    if (r.ok) setSaved(value === "off" ? "Drink-water reminders are off." : `We will remind you every ${value} hours.`);
    else setError(r.error);
  }

  async function deleteAccount() {
    setBusy(true);
    setError(null);
    const r = await api.deleteMyAccount(sb);
    if (!r.ok) {
      setBusy(false);
      return setError(r.error);
    }
    await sb.auth.signOut();
    router.replace("/");
  }

  return (
    <section className="wg-panel">
      <h2 className="wg-section">Account</h2>
      {role === "customer" && (
        <>
          <label htmlFor="hydration">Drink-water reminders</label>
          <select id="hydration" value={hours} onChange={(e) => saveHydration(e.target.value)}>
            <option value="off">Off</option>
            {HOURS.map((h) => <option key={h} value={h}>Every {h} hours</option>)}
          </select>
          {saved && <p className="wg-muted">{saved}</p>}
        </>
      )}

      <div style={{ marginTop: 16 }}>
        <label htmlFor="new-passphrase">Recovery passphrase (4+ words, 20+ characters)</label>
        <input id="new-passphrase" type="password" autoComplete="off" value={passphrase}
               onChange={(e) => setPassphrase(e.target.value)} />
        <button className="wg-signout" onClick={savePassphrase} disabled={!passphrase}>Save recovery passphrase</button>
        {passphraseSaved && <p className="wg-muted">{passphraseSaved}</p>}
      </div>

      <div style={{ marginTop: 16 }}>
        {!confirming ? (
          <button className="wg-signout" onClick={() => setConfirming(true)}>Delete my account</button>
        ) : (
          <>
            <p className="wg-muted">
              This removes your name, phone and address and signs you out for good. Past orders stay in the records without personal details.
              Type DELETE to confirm.
            </p>
            <input aria-label="Type DELETE to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} />
            <div className="wg-stack" style={{ marginTop: 8 }}>
              <button className="wg-danger" disabled={busy || typed !== "DELETE"} onClick={deleteAccount}>
                {busy ? "Deleting…" : "Delete account"}
              </button>
              <button className="wg-signout" onClick={() => { setConfirming(false); setTyped(""); }}>Keep account</button>
            </div>
          </>
        )}
      </div>
      {error && <p className="wg-err">{error}</p>}
    </section>
  );
}
