"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { homeFor, useAccount } from "@/lib/useAccount";

export default function SignInPage() {
  const router = useRouter();
  const { sb } = useAccount();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    const r = await api.myProfile(sb);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    if (!r.data) {
      await sb.auth.signOut();
      return setError("This email has no Water Guy profile. Create an account first.");
    }
    router.push(homeFor(r.data.role));
  }

  return (
    <main>
      <h1>Sign in</h1>
      {step === "email" ? (
        <form className="card" onSubmit={sendCode}>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email}
                 onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <p className="mut">We email you a 6-digit code. No password.</p>
          {error && <div className="err">{error}</div>}
          <button className="primary" disabled={busy}>{busy ? "Sending…" : "Send code"}</button>
        </form>
      ) : (
        <form className="card" onSubmit={verify}>
          <p className="mut">Code sent to <b>{email}</b>.</p>
          <label htmlFor="code">6-digit code</label>
          <input id="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6}
                 value={code} onChange={(e) => setCode(e.target.value)} />
          {error && <div className="err">{error}</div>}
          <button className="primary" disabled={busy}>{busy ? "Checking…" : "Sign in"}</button>
          <button type="button" className="primary" style={{ background: "#fff", color: "var(--ink)", border: "1px solid var(--line)" }}
                  onClick={() => { setStep("email"); setError(null); }}>Use a different email</button>
        </form>
      )}
      <p className="mut" style={{ marginTop: 16 }}>New here? <Link href="/sign-up">Create an account</Link></p>
    </main>
  );
}
