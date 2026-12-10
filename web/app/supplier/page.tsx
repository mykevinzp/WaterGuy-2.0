"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { homeFor, useAccount } from "@/lib/useAccount";

// Placeholder until the supplier board is built. Only the account gate is live.
export default function SupplierPage() {
  const router = useRouter();
  const { state, signOut } = useAccount();

  useEffect(() => {
    if (state.status === "signed-out") router.replace("/sign-in");
    if (state.status === "no-profile") router.replace("/sign-up");
    if (state.status === "ready" && state.profile.role !== "supplier") router.replace(homeFor(state.profile.role));
  }, [state, router]);

  if (state.status === "error") return <main><p className="err">{state.error}</p></main>;
  if (state.status !== "ready" || state.profile.role !== "supplier") return <main><p className="mut">Loading…</p></main>;

  return (
    <main>
      <div className="row">
        <h1>{state.profile.company || "Supplier"}</h1>
        <button onClick={signOut}>Sign out</button>
      </div>
      <div className="card">
        <p>The supplier board is next. Your account is ready.</p>
        <p className="mut">Signed in as {state.profile.fullName}</p>
      </div>
      <p className="mut"><Link href="/">Home</Link></p>
    </main>
  );
}
