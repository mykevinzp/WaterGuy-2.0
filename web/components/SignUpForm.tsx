"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import Terms from "@/components/Terms";
import { Shell } from "@/components/Brand";
import { api, type RegisterInput } from "@/lib/api";
import { passphraseProblem, passwordProblem } from "@/lib/password";
import { homeFor, useAccount } from "@/lib/useAccount";

type Role = "customer" | "supplier";

// One sign-up path per role, in three short steps: account, about you, terms. The role is fixed by the page that renders it.
export default function SignUpForm({ role }: { role: Role }) {
  const router = useRouter();
  const { sb } = useAccount();
  const isSupplier = role === "supplier";
  const [phase, setPhase] = useState<"form" | "code">("form");
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [hasSession, setHasSession] = useState(false);
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [showSecrets, setShowSecrets] = useState(false);
  const [codeType, setCodeType] = useState<"signup" | "email">("signup");
  const [fullName, setFullName] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [houseNo, setHouseNo] = useState("");
  const [street, setStreet] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => {
      setHasSession(!!data.session);
      setSessionEmail(data.session?.user.email ?? null);
      // Already signed in (no profile yet): the account step is done.
      if (data.session) setStep(2);
    });
  }, [sb]);

  // Saves the profile once the email is verified. Runs after the code step, or directly on retry.
  async function saveDetails() {
    const input: RegisterInput = { role, fullName, company, phone, houseNo, street, consent };
    const r = await api.register(sb, input);
    if (!r.ok) {
      setBusy(false);
      setError(r.error.includes("already registered")
        ? "This phone number or email already has a Water Guy account. Sign in instead."
        : r.error);
      return;
    }
    // Recovery passphrase, saved now that the account exists. Failure here is rare; account settings can retry.
    if (passphrase) await api.setRecoveryPassphrase(sb, passphrase.trim());
    const me = await api.myProfile(sb);
    setBusy(false);
    if (me.ok && me.data) router.push(homeFor(me.data.role));
  }

  // Step 1 check: email and password, before moving on.
  function checkAccount(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    const pwProblem = passwordProblem(password);
    if (pwProblem) return setError(pwProblem);
    if (password !== confirmPassword) return setError("The two passwords do not match.");
    const ppProblem = passphraseProblem(passphrase);
    if (ppProblem) return setError(ppProblem);
    if (passphrase.trim() !== confirmPassphrase.trim()) return setError("The two recovery passphrases do not match.");
    setStep(2);
  }

  // Final step: creates the account (after email confirmation, if it is on), then saves the profile.
  async function submitForm(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!consent) return setError("Please accept the terms and privacy notice.");
    setBusy(true);
    if (hasSession) return saveDetails();

    const { data, error } = await sb.auth.signUp({ email: email.trim(), password });
    if (error) {
      setBusy(false);
      return setError(/already registered/i.test(error.message)
        ? "This email already has an account. Sign in instead."
        : error.message);
    }
    // If email confirmation is off, the session exists now. Otherwise confirm the emailed code first.
    if (data.session) {
      setHasSession(true);
      return saveDetails();
    }
    setBusy(false);
    setCodeType("signup");
    setPhase("code");
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: codeType });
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
      <Shell auth accent={isSupplier ? "supplier" : undefined}>
        <h1 className="wg-title">Check your email</h1>
        <form className="wg-panel" onSubmit={verifyCode}>
          <p className="wg-muted">Enter the 6-digit code sent to <b>{email}</b>.</p>
          <label htmlFor="code">6-digit code</label>
          <input id="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6}
                 value={code} onChange={(e) => setCode(e.target.value)} />
          {error && <p className="wg-err">{error}</p>}
          <button className="wg-primary" disabled={busy}>{busy ? "Creating account…" : "Verify and create account"}</button>
          <button type="button" className="wg-ghost" onClick={() => { setPhase("form"); setError(null); }}>Back</button>
        </form>
      </Shell>
    );
  }

  const title = isSupplier ? "Sign up as a supplier" : "Sign up as a customer";
  const stepCount = hasSession ? "Step 2 of 3" : `Step ${step} of 3`;

  return (
    <Shell auth accent={isSupplier ? "supplier" : undefined}>
      <h1 className="wg-title">{title}</h1>
      <p className="wg-muted">{stepCount}</p>

      {step === 1 && (
        <form className="wg-panel" onSubmit={checkAccount}>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email}
                 onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <label htmlFor="password">Password</label>
          <input id="password" type={showSecrets ? "text" : "password"} autoComplete="new-password" required
                 value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="wg-muted">10+ characters, with an upper-case letter, a lower-case letter, a number and a symbol.</p>
          <label htmlFor="confirm-password">Confirm password</label>
          <input id="confirm-password" type={showSecrets ? "text" : "password"} autoComplete="new-password" required
                 value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
          <label htmlFor="passphrase">Recovery passphrase</label>
          <input id="passphrase" type={showSecrets ? "text" : "password"} autoComplete="off" required
                 value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
          <p className="wg-muted">Use 4 or more words, for example &ldquo;river lamp window coffee morning&rdquo;. You need it to reset your password if you forget it.</p>
          <label htmlFor="confirm-passphrase">Confirm recovery passphrase</label>
          <input id="confirm-passphrase" type={showSecrets ? "text" : "password"} autoComplete="off" required
                 value={confirmPassphrase} onChange={(e) => setConfirmPassphrase(e.target.value)} />
          <label className="check">
            <input type="checkbox" checked={showSecrets} onChange={(e) => setShowSecrets(e.target.checked)} />
            Show passwords
          </label>
          {error && <p className="wg-err">{error}</p>}
          <button className="wg-primary">Next</button>
        </form>
      )}

      {step === 2 && (
        <form className="wg-panel" onSubmit={(e) => { e.preventDefault(); setError(null); setStep(3); }}>
          {hasSession && sessionEmail && (
            <p className="wg-notice">Signed in as <b>{sessionEmail}</b>. Add your details to finish.</p>
          )}
          <label htmlFor="name">{isSupplier ? "Full name (first and last)" : "Full name (optional)"}</label>
          <input id="name" autoComplete="name" required={isSupplier} value={fullName}
                 onChange={(e) => setFullName(e.target.value)} />

          {isSupplier ? (
            <>
              <label htmlFor="company">Water company or brand</label>
              <input id="company" required value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Pure Aqua" />
            </>
          ) : (
            <>
              <div className="wg-pair">
                <div>
                  <label htmlFor="house">House number</label>
                  <input id="house" required value={houseNo} onChange={(e) => setHouseNo(e.target.value)} placeholder="e.g. 12 or Flat 3B" />
                </div>
                <div>
                  <label htmlFor="street">Street and area</label>
                  <input id="street" required value={street} onChange={(e) => setStreet(e.target.value)} placeholder="Street, area, city" />
                </div>
              </div>
              <p className="wg-muted">Suppliers see your street and landmark first. Your house number is shown only after a supplier accepts.</p>
            </>
          )}

          <label htmlFor="phone">Phone number</label>
          <input id="phone" type="tel" autoComplete="tel" required value={phone}
                 onChange={(e) => setPhone(e.target.value)} placeholder="080…" />
          {!hasSession && <button type="button" className="wg-ghost" onClick={() => setStep(1)}>Back</button>}
          <button className="wg-primary">Next</button>
        </form>
      )}

      {step === 3 && (
        <form className="wg-panel" onSubmit={submitForm}>
          <Terms />
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            I agree to the terms and privacy notice.
          </label>
          {error && <p className="wg-err">{error}</p>}
          <button className="wg-primary" disabled={busy}>
            {busy ? "Please wait…" : hasSession ? "Save my details" : "Create account"}
          </button>
          <button type="button" className="wg-ghost" onClick={() => { setStep(2); setError(null); }}>Back</button>
        </form>
      )}

      {step === 1 && (
        <p className="wg-muted wg-foot">
          Already registered? <Link href="/sign-in">Sign in</Link>
        </p>
      )}
      {step === 1 && (
        <p className="wg-muted wg-foot">
          {isSupplier ? <>Want to order water instead? <Link href="/sign-up/customer">Sign up as a customer</Link></>
                      : <>Supply water? <Link href="/sign-up/supplier">Sign up as a supplier</Link></>}
        </p>
      )}
    </Shell>
  );
}
