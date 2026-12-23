"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Shell } from "@/components/Brand";
import { api } from "@/lib/api";
import { passwordProblem } from "@/lib/password";
import { useAccount } from "@/lib/useAccount";

// Reset a forgotten password with the email address and the recovery passphrase set at sign-up.
export default function RecoverPage() {
  const { sb } = useAccount();
  const [email, setEmail] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== confirm) return setError("The two passwords do not match.");
    setBusy(true);
    const r = await api.recoverAccount(sb, email.trim(), passphrase.trim(), password);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    if (!r.data.ok) return setError(r.data.error ?? "Could not reset the password.");
    setDone(true);
  }

  if (done) {
    return (
      <Shell auth>
        <h1 className="wg-title">Password changed</h1>
        <section className="wg-panel">
          <p className="wg-muted">You can now sign in with your new password.</p>
          <Link className="wg-primary wg-linkbtn" href="/sign-in">Sign in</Link>
        </section>
      </Shell>
    );
  }

  return (
    <Shell auth>
      <h1 className="wg-title">Reset your password</h1>
      <form className="wg-panel" onSubmit={submit}>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <label htmlFor="passphrase">Recovery passphrase</label>
        <input id="passphrase" type={show ? "text" : "password"} autoComplete="off" required value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
        <label htmlFor="new-password">New password</label>
        <input id="new-password" type={show ? "text" : "password"} autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <p className="wg-muted">10+ characters, with an upper-case letter, a lower-case letter, a number and a symbol.</p>
        <label htmlFor="confirm">Confirm new password</label>
        <input id="confirm" type={show ? "text" : "password"} autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        <label className="check">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          Show passwords
        </label>
        {error && <p className="wg-err">{error}</p>}
        <button className="wg-primary" disabled={busy}>{busy ? "Please wait…" : "Reset password"}</button>
      </form>
      <p className="wg-muted wg-foot"><Link href="/sign-in">Back to sign in</Link></p>
    </Shell>
  );
}
