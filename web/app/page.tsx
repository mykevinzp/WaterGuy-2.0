"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAccount, homeFor } from "@/lib/useAccount";
import Image from "next/image";

const SLIDE_MS = 4200; // how long each intro screen stays up before moving on
const EXIT_MS = 800; // matches the slide-out animation in globals.css
const SWAP_MS = 420; // the current slide fades out before the next one appears

// Opening screens: 1) app icon, 2) logo and tagline. They advance on their own, then slide out to sign-up.
// Signed-in users skip straight to their own screen.
export default function IntroPage() {
  const router = useRouter();
  const { state } = useAccount();
  const [step, setStep] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false); // set once the visitor taps, so they stay in control
  const [exiting, setExiting] = useState(false);
  // Fades the current slide out, then shows the next one.
  function goTo(next: number) {
    setExiting(true);
    setTimeout(() => { setStep(next); setExiting(false); }, SWAP_MS);
  }
  const settled = state.status !== "loading" && state.status !== "ready";
  // While the account check runs, the words screen shows with no controls. Once known, the icon screen runs as usual.
  const words = step === 1 || !settled;
  const finalStep = step === 1 && settled;

  // Signed-in users go straight to their own screen.
  useEffect(() => {
    if (state.status === "ready") router.replace(homeFor(state.profile.role));
  }, [state, router]);

  // Auto-advance: icon -> words -> slide out. Waits until we know the visitor is signed out.
  useEffect(() => {
    if (!settled || leaving || paused || exiting) return;
    const t = setTimeout(() => {
      if (step === 0) goTo(1);
      else setLeaving(true);
    }, SLIDE_MS);
    return () => clearTimeout(t);
  }, [step, leaving, settled, paused, exiting]);

  // After the slide-out finishes, go to sign-up.
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => router.push("/sign-up"), EXIT_MS);
    return () => clearTimeout(t);
  }, [leaving, router]);

  return (
    <div className={leaving ? "wg-intro is-leaving" : exiting ? "wg-intro is-exiting" : "wg-intro"} onPointerDown={() => setPaused(true)}>
      <div className="wg-intro-top">
        {!words && <button className="wg-intro-skip" onClick={() => goTo(1)}>Skip</button>}
      </div>

      {/* key replays the entrance animation each time the slide changes. */}
      {!words ? (
        <section key="icon" className="wg-intro-slide" aria-label="Water Guy">
          <Image src="/intro-icon.png" width={512} height={512} alt="Water Guy app icon" className="wg-appicon" />
        </section>
      ) : (
        <section key="words" className="wg-intro-slide" aria-label="Water Guy. Feel the ease.">
          <div className="wg-words-stack">
            <div className="wg-intro-logo-card">
              <Image src="/logo.png" width={768} height={512} alt="Water Guy" />
            </div>
            <h1 className="wg-intro-head wg-caps">
              <span className="wg-word">Feel the</span>
              <span className="wg-word">ease</span>
            </h1>
          </div>
        </section>
      )}

      <div key={`foot-${step}`} className="wg-intro-foot">
        <div className="wg-dots" aria-hidden="true">
          <span className={!words ? "on" : ""} />
          <span className={words ? "on" : ""} />
        </div>
        {finalStep && (
          <>
            <Link href="/sign-up" className="wg-intro-cta">Get started</Link>
            <Link href="/sign-in" className="wg-intro-link">I already have an account</Link>
          </>
        )}
      </div>
    </div>
  );
}
