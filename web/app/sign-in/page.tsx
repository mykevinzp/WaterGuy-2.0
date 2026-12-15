"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Shell } from "@/components/Brand";
import { api } from "@/lib/api";
import { homeFor, useAccount } from "@/lib/useAccount";

export default function SignInPage() {
  const router = useRouter();
  const { sb } = useAccount();
  const [step, setStep] = useState<"password" | "email" | "code">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Goes to the profile's home screen once signed in. Signs out if no profile exists.
  async function finishSignIn() {
    const r = await api.myProfile(sb);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    if (!r.data) {
      await sb.auth.signOut();
      return setError("This email has no Water Guy profile. Create an account first.");
    }
    router.push(homeFor(r.data.role));
  }

  async function signInWithPassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setBusy(false);
      return setError(/invalid login/i.test(error.message)
        ? "Wrong email or password. Try again, or use a code instead."
        : error.message);
    }
    await finishSignIn();
  }

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await sb.auth.signInWithOtp({
      email: email.trim(),
      // Sign-in never creates accounts. New users go through sign-up.
      options: { shouldCreateUser: false },
    });
    setBusy(false);
    if (error) {
      setError(/not allowed|signups/i.test(error.message)
        ? "No account for this email. Create one first."
        : error.message);
      return;
    }
    setStep("code");
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    if (error) {
      setBusy(false);
      setError(error.message);
      return;
    }
    await finishSignIn();
  }

  return (
    <Shell>
      <h1 className="wg-title">Welcome back</h1>
      {step === "password" ? (
        <form className="wg-panel" onSubmit={signInWithPassword}>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email}
                 onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" required value={password}
                 onChange={(e) => setPassword(e.target.value)} />
          {error && <p className="wg-err">{error}</p>}
          <button className="wg-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          <button type="button" className="wg-ghost" onClick={() => { setStep("email"); setError(null); }}>Sign in with a code instead</button>
        </form>
      ) : step === "email" ? (
        <form className="wg-panel" onSubmit={sendCode}>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email}
                 onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <p className="wg-muted">We email you a 6-digit code.</p>
          {error && <p className="wg-err">{error}</p>}
          <button className="wg-primary" disabled={busy}>{busy ? "Sending…" : "Send code"}</button>
          <button type="button" className="wg-ghost" onClick={() => { setStep("password"); setError(null); }}>Use a password instead</button>
        </form>
      ) : (
        <form className="wg-panel" onSubmit={verify}>
          <p className="wg-muted">Code sent to <b>{email}</b>.</p>
          <label htmlFor="code">6-digit code</label>
          <input id="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6}
                 value={code} onChange={(e) => setCode(e.target.value)} />
          {error && <p className="wg-err">{error}</p>}
          <button className="wg-primary" disabled={busy}>{busy ? "Checking…" : "Sign in"}</button>
          <button type="button" className="wg-ghost" onClick={() => { setStep("email"); setError(null); }}>Use a different email</button>
        </form>
      )}
      <p className="wg-muted wg-foot">New here? <Link href="/sign-up">Create an account</Link></p>
    </Shell>
  );
}
