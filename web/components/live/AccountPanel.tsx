"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type Profile } from "@/lib/api";
import { passphraseProblem } from "@/lib/password";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import AddressBook from "@/components/live/AddressBook";

export default function AccountPanel({ profile }: { profile: Pick<Profile, "fullName"> }) {
  const router = useRouter();
  const sb = useMemo(() => createSupabaseBrowserClient(), []);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [passphraseSaved, setPassphraseSaved] = useState<string | null>(null);

  useEffect(() => {
    sb.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, [sb]);

  async function savePassphrase() {
    setError(null);
    setPassphraseSaved(null);
    const problem = passphraseProblem(passphrase);
    if (problem) return setError(problem);
    const r = await api.setRecoveryPassphrase(sb, passphrase.trim());
    if (r.ok) {
      setPassphrase("");
      setPassphraseSaved("Recovery passphrase saved.");
    } else {
      setError(r.error);
    }
  }

  async function deleteAccount() {
    setBusy(true);
    setError(null);
    const r = await api.deleteMyAccount(sb);
    if (!r.ok) {
      setBusy(false);
      setError(r.error);
      return;
    }
    await sb.auth.signOut();
    router.replace("/");
  }

  return (
    <section className="wg-panel">
      <div className="wg-account-profile">
        <p className="wg-account-label">Profile</p>
        <p className="wg-account-name">{profile.fullName}</p>
        {email && <p className="wg-account-email">{email}</p>}
      </div>

      <AddressBook />

      <div>
        <label htmlFor="new-passphrase">Recovery passphrase (4+ words, 20+ characters)</label>
        <input
          id="new-passphrase"
          type="password"
          autoComplete="off"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
        />
        <button className="wg-primary" style={{ marginTop: 12 }} onClick={savePassphrase} disabled={!passphrase}>
          Save recovery passphrase
        </button>
        {passphraseSaved && <p className="wg-muted">{passphraseSaved}</p>}
      </div>

      <div style={{ marginTop: 16 }}>
        {!confirming ? (
          <button className="wg-menu-row wg-menu-danger" onClick={() => setConfirming(true)}>
            Delete my account
          </button>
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
              <button className="wg-ghost" onClick={() => { setConfirming(false); setTyped(""); }}>
                Keep account
              </button>
            </div>
          </>
        )}
      </div>
      {error && <p className="wg-err">{error}</p>}
    </section>
  );
}
