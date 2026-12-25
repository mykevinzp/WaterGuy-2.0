"use client";
import { useRouter } from "next/navigation";
import { useBusy } from "@/lib/busy";
import { useEffect } from "react";
import { ErrorPanel } from "@/components/Brand";
import CustomerLive from "@/components/live/CustomerLive";
import { homeFor, useAccount } from "@/lib/useAccount";

// Account gate + customer ordering, connected to the database.
export default function CustomerPage() {
  const router = useRouter();
  const { state, signOut } = useAccount();
  useBusy(state.status === "loading");

  useEffect(() => {
    if (state.status === "signed-out") router.replace("/sign-in");
    if (state.status === "no-profile") router.replace("/sign-up");
    if (state.status === "ready" && state.profile.role !== "customer") router.replace(homeFor(state.profile.role));
  }, [state, router]);

  if (state.status === "error") {
    return (
      <div className="wg-app wg-supplier"><div className="wg-screen">
        <ErrorPanel message={state.error} onRetry={() => location.reload()} />
      </div></div>
    );
  }
  if (state.status !== "ready" || state.profile.role !== "customer") {
    return <div className="wg-app wg-supplier"><div className="wg-screen"><p className="wg-muted">Loading…</p></div></div>;
  }

  const { houseNo, street } = state.profile;
  const address = [houseNo, street].filter(Boolean).join(", ");

  return (
    <div className="wg-app wg-supplier">
      <div className="wg-screen">
        <CustomerLive address={address || undefined} onSignOut={signOut} hydrationHours={state.profile.hydrationHours} hydrationOff={state.profile.hydrationOff} />
      </div>
    </div>
  );
}
