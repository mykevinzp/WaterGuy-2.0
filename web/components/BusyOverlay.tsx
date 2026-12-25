"use client";
import { usePathname } from "next/navigation";
import Splash from "@/components/Splash";
import { useIsBusy } from "@/lib/busy";

// Signed-in areas only. Public pages (intro, sign-in, sign-up, FAQ, admin) never show it.
const SIGNED_IN = ["/customer", "/supplier", "/history", "/alerts", "/water"];

// One splash over the whole screen while signed-in data loads. It leaves only when nothing is loading.
export default function BusyOverlay() {
  const pathname = usePathname();
  const busy = useIsBusy();
  const signedIn = SIGNED_IN.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (!signedIn || !busy) return null;
  return (
    <div className="wg-splash-overlay">
      <Splash />
    </div>
  );
}
