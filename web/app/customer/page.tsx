"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { homeFor, useAccount } from "@/lib/useAccount";

// Placeholder until the ordering screens are built. Only the account gate is live.
export default function CustomerPage() {
  const router = useRouter();
  const { state, signOut } = useAccount();

  useEffect(() => {
    if (state.status === "signed-out") router.replace("/sign-in");
    if (state.status === "no-profile") router.replace("/sign-up");
    if (state.status === "ready" && state.profile.role !== "customer") router.replace(homeFor(state.profile.role));
  }, [state, router]);

  if (state.status === "error") return <main><p className="err">{state.error}</p></main>;
  if (state.status !== "ready" || state.profile.role !== "customer") return <main><p className="mut">Loading…</p></main>;

  return (
    <main>
      <div className="row">
        <h1>Hello{state.profile.fullName ? `, ${state.profile.fullName}` : ""}</h1>
        <button onClick={signOut}>Sign out</button>
      </div>
      <div className="card">
        <p>Ordering screens are next. Your account is ready.</p>
        <p className="mut">Delivering to {state.profile.houseNo}, {state.profile.street}</p>
      </div>
      <p className="mut"><Link href="/">Home</Link></p>
    </main>
  );
}
