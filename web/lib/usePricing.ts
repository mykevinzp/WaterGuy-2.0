"use client";
import { useEffect, useState } from "react";
import { api, type Pricing } from "@/lib/api";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

// Prices come from the database (app_config), not from the code. Loaded once per page visit.
let cached: Pricing | null = null;

export function usePricing(): Pricing | null {
  const [pricing, setPricing] = useState<Pricing | null>(cached);
  useEffect(() => {
    if (cached) return;
    api.pricing(createSupabaseBrowserClient()).then((r) => {
      if (r.ok) {
        cached = r.data;
        setPricing(r.data);
      }
    });
  }, []);
  return pricing;
}
