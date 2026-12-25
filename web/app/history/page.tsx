"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBusy } from "@/lib/busy";
import { useEffect } from "react";
import { Dashboard } from "@/components/live/Dashboard";
import { ErrorPanel } from "@/components/Brand";
import { homeFor, useAccount } from "@/lib/useAccount";

// Order history (customer) or sales history (supplier). Reached from the side menu, not the home screen.
export default function HistoryPage() {
  const router = useRouter();
  const { state } = useAccount();
  useBusy(state.status === "loading");

  useEffect(() => {
    if (state.status === "signed-out") router.replace("/sign-in");
    if (state.status === "no-profile") router.replace("/sign-up");
    if (state.status === "ready" && state.profile.role === "admin") router.replace(homeFor(state.profile.role));
  }, [state, router]);

  if (state.status === "error") {
    return (
      <div className="wg-app"><div className="wg-screen">
        <ErrorPanel message={state.error} onRetry={() => location.reload()} />
      </div></div>
    );
  }
  if (state.status !== "ready" || state.profile.role === "admin") {
    return <div className="wg-app"><div className="wg-screen"><p className="wg-muted">Loading…</p></div></div>;
  }

  const role = state.profile.role === "supplier" ? "supplier" : "customer";
  const title = role === "supplier" ? "Sales history" : "Request history";

  return (
    <div className="wg-app">
      <div className="wg-screen">
        <header className="wg-history-head">
          <Link href={homeFor(state.profile.role)} className="wg-ghost wg-back">← Back</Link>
        </header>
        <h1 className="wg-title">{title}</h1>
        <Dashboard role={role} />
      </div>
    </div>
  );
}
