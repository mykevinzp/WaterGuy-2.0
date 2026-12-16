import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";
import ThemeInit from "@/components/ThemeInit";

// Archivo (with its width axis) is bundled with the app, so no third-party request on page load.
// It is used only for the intro headline; the rest of the app uses system fonts.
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
        {children}
      </body>
    </html>
  );
}
