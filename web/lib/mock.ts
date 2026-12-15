// Sample data for the UI-only pass (step 1). Nothing here talks to Supabase.
export type DemoState = "order" | "waiting" | "onTheWay" | "arrived" | "delivered";

export const MIN_BAGS = 5;
export const PRICE_PER_BAG = 400;

export const DEMO = {
  address: "12, Admiralty Way, Lekki",
  landmark: "Opposite the blue gate",
  note: "Call at the gate",
  pin: "482915",
  acceptSec: 4 * 60 + 52,
  arriveSec: 24 * 60 + 10,
  handoverSec: 9 * 60 + 40,
  supplier: {
    name: "Tunde Bello",
    company: "Crystal Wave",
    rating: 4.8,
    ratings: 126,
    phone: "+234 800 000 0000",
    whatsapp: "2348000000000",
  },
};

// Customer: last delivery, shown as a one-tap reorder.
export const LAST_ORDER = { bags: 10, supplier: "Crystal Wave", when: "Yesterday, 4:12 pm" };

// Supplier: today's totals, shown at the top of the requests screen.
export const TODAY = { deliveries: 4, bags: 32, cash: 12800 };

export const fmtNaira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

// Whole seconds only: the server sends fractional epoch times, which must not show as decimals.
export const fmtClock = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
