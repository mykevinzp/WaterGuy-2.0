import type { Metadata } from "next";
import "./globals.css";

// System fonts only: no third-party font requests on page load.
export const metadata: Metadata = {
  title: "Water Guy",
  description: "Water delivery ordering and handover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
