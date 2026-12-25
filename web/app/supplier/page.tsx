"use client";
import { useRouter } from "next/navigation";
import { useBusy } from "@/lib/busy";
import { useEffect } from "react";
import { ErrorPanel } from "@/components/Brand";
import SupplierLive from "@/components/live/SupplierLive";
import { homeFor, useAccount } from "@/lib/useAccount";

// Account gate + supplier board, connected to the database.
export default function SupplierPage() {
  const router = useRouter();
  const { state, signOut } = useAccount();
  useBusy(state.status === "loading");

  useEffect(() => {
    if (state.status === "signed-out") router.replace("/sign-in");
    if (state.status === "no-profile") router.replace("/sign-up");
    if (state.status === "ready" && state.profile.role !== "supplier") router.replace(homeFor(state.profile.role));
  }, [state, router]);

  if (state.status === "error") {
    return (
      <div className="wg-app wg-supplier"><div className="wg-screen">
        <ErrorPanel message={state.error} onRetry={() => location.reload()} />
      </div></div>
    );
  }
  if (state.status !== "ready" || state.profile.role !== "supplier") {
    return <div className="wg-app wg-supplier"><div className="wg-screen"><p className="wg-muted">Loading…</p></div></div>;
  }

  return (
    <div className="wg-app wg-supplier">
      <div className="wg-screen">
        <SupplierLive onSignOut={signOut} />
      </div>
    </div>
  );
}
