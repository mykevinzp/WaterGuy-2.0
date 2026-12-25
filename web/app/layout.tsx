import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";
import ThemeInit from "@/components/ThemeInit";
import BusyOverlay from "@/components/BusyOverlay";

// Archivo (with its width axis) is bundled with the app, so no third-party request on page load.
// Archivo is bundled locally and used across the app so mobile and desktop share one type voice.
export const metadata: Metadata = {
  title: "Water Guy",
  description: "Water delivery ordering and handover",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Water Guy", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#0c5d8c",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeInit />
        <BusyOverlay />
        {children}
      </body>
    </html>
  );
}
