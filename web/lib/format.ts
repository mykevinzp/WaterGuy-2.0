export const fmtNaira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

// Whole seconds only: the server sends fractional epoch times, which must not show as decimals.
export const fmtClock = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
