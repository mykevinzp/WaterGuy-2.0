"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import Terms from "@/components/Terms";
import { api, type RegisterInput } from "@/lib/api";
import { homeFor, useAccount } from "@/lib/useAccount";

export default function SignUpPage() {
  const router = useRouter();
  const { sb } = useAccount();
  const [role, setRole] = useState<"customer" | "supplier">("customer");
  const [phase, setPhase] = useState<"form" | "code">("form");
  const [hasSession, setHasSession] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [houseNo, setHouseNo] = useState("");
  const [street, setStreet] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setHasSession(!!data.session));
  }, [sb]);

  // Saves the profile once the email is verified. Runs after the code step, or directly on retry.
  async function saveDetails() {
    const input: RegisterInput = { role, fullName, company, phone, houseNo, street, consent };
    const r = await api.register(sb, input);
    if (!r.ok) {
      setBusy(false);
      setError(r.error.includes("already registered")
        ? "This account already exists. Sign in instead."
        : r.error);
      return;
    }
    const me = await api.myProfile(sb);
    setBusy(false);
    if (me.ok && me.data) router.push(homeFor(me.data.role));
  }

  async function submitForm(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!consent) return setError("Please accept the terms and privacy notice.");
    setBusy(true);
    if (hasSession) return saveDetails();

    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setBusy(false);
      return setError("Enter a valid email address.");
    }
    const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) return setError(error.message);
    setPhase("code");
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    if (error) {
      setBusy(false);
      return setError(error.message);
    }
    setHasSession(true);
    setPhase("form");
    await saveDetails();
  }

  if (phase === "code") {
    return (
      <main>
        <h1>Check your email</h1>
        <form className="card" onSubmit={verifyCode}>
          <p className="mut">Enter the 6-digit code sent to <b>{email}</b>.</p>
          <label htmlFor="code">6-digit code</label>
          <input id="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6}
                 value={code} onChange={(e) => setCode(e.target.value)} />
          {error && <div className="err">{error}</div>}
          <button className="primary" disabled={busy}>{busy ? "Creating account…" : "Verify and create account"}</button>
          <button type="button" className="primary" style={{ background: "#fff", color: "var(--ink)", border: "1px solid var(--line)" }}
                  onClick={() => { setPhase("form"); setError(null); }}>Back</button>
        </form>
      </main>
    );
  }

  return (
    <main>
      <h1>Create account</h1>
      <form className="card" onSubmit={submitForm}>
        <label>I am a</label>
        <div className="seg" role="group" aria-label="Account type">
          <button type="button" aria-pressed={role === "customer"} onClick={() => setRole("customer")}>Customer</button>
          <button type="button" aria-pressed={role === "supplier"} onClick={() => setRole("supplier")}>Supplier</button>
        </div>

        {!hasSession && (
          <>
            <label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="email" required value={email}
                   onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </>
        )}

        <label htmlFor="name">{role === "supplier" ? "Full name (first and last)" : "Full name (optional)"}</label>
        <input id="name" autoComplete="name" required={role === "supplier"} value={fullName}
               onChange={(e) => setFullName(e.target.value)} />

        {role === "supplier" ? (
          <>
            <label htmlFor="company">Water company or brand</label>
            <input id="company" required value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Pure Aqua" />
          </>
        ) : (
          <>
            <label htmlFor="house">House number</label>
            <input id="house" required value={houseNo} onChange={(e) => setHouseNo(e.target.value)} placeholder="e.g. 12 or Flat 3B" />
            <label htmlFor="street">Street and area</label>
            <input id="street" required value={street} onChange={(e) => setStreet(e.target.value)} placeholder="Street, area, city" />
            <p className="mut">Suppliers see your street and landmark first. Your house number is shown only after a supplier accepts.</p>
          </>
        )}

        <label htmlFor="phone">Phone number</label>
        <input id="phone" type="tel" autoComplete="tel" required value={phone}
               onChange={(e) => setPhone(e.target.value)} placeholder="080…" />

        <Terms />
        <label className="check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          I agree to the terms and privacy notice.
        </label>

        {error && <div className="err">{error}</div>}
        <button className="primary" disabled={busy}>
          {busy ? "Please wait…" : hasSession ? "Save my details" : "Send code"}
        </button>
      </form>
      <p className="mut" style={{ marginTop: 16 }}>Already registered? <Link href="/sign-in">Sign in</Link></p>
    </main>
  );
}
