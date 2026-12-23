"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Shell } from "@/components/Brand";
import { api } from "@/lib/api";
import { homeFor, useAccount } from "@/lib/useAccount";

// Sign-in is by email and password only.
export default function SignInPage() {
  const router = useRouter();
  const { sb } = useAccount();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signIn(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setBusy(false);
      return setError(/invalid login/i.test(error.message) ? "Wrong email or password." : error.message);
    }
    // Goes to the profile's home screen. Signs out if no profile exists.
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
    <Shell auth>
      <h1 className="wg-title">Welcome back</h1>
      <form className="wg-panel" onSubmit={signIn}>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="email" required value={email}
               onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <label htmlFor="password">Password</label>
        <input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password}
               onChange={(e) => setPassword(e.target.value)} />
        <label className="check">
          <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
          Show password
        </label>
        {error && <p className="wg-err">{error}</p>}
        <button className="wg-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="wg-muted wg-foot"><Link href="/recover">Forgot your password?</Link></p>
      <p className="wg-muted wg-foot">New here? <Link href="/sign-up">Create an account</Link></p>
    </Shell>
  );
}
