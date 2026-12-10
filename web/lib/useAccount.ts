"use client";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { api, type Profile } from "@/lib/api";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export type AccountState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "no-profile" }
  | { status: "error"; error: string }
  | { status: "ready"; profile: Profile };

// Loads the signed-in user's profile. Access control is enforced by the database;
// this only decides what the page shows.
export function useAccount(): { state: AccountState; sb: SupabaseClient; signOut: () => Promise<void> } {
  const [sb] = useState(() => createSupabaseBrowserClient());
  const [state, setState] = useState<AccountState>({ status: "loading" });

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await sb.auth.getSession();
      if (!alive) return;
      if (!data.session) return setState({ status: "signed-out" });
      const r = await api.myProfile(sb);
      if (!alive) return;
      if (!r.ok) setState({ status: "error", error: r.error });
      else if (!r.data) setState({ status: "no-profile" });
      else setState({ status: "ready", profile: r.data });
    })();
    const { data: sub } = sb.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setState({ status: "signed-out" });
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [sb]);

  async function signOut() {
    await sb.auth.signOut();
    setState({ status: "signed-out" });
  }

  return { state, sb, signOut };
}

export function homeFor(role: Profile["role"]): string {
  if (role === "admin") return "/admin";
  if (role === "supplier") return "/supplier";
  return "/customer";
}
