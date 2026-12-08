import type { Metadata, Viewport } from "next";
import { setRequestLocale } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { dmSans, fraunces } from "@/lib/fonts";
import "../globals.css";

export const metadata: Metadata = {
  title: { default: "Nido Business", template: "%s · Nido Business" },
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" },
};
export const viewport: Viewport = { themeColor: "#40553d", width: "device-width", initialScale: 1, viewportFit: "cover" };

/** Root layout for staff apps (admin, kitchen, service, reception, POS). Staff UI is in Spanish. */
export default function StaffRootLayout({ children }: { children: React.ReactNode }) {
  setRequestLocale("es");
  return (
    <html lang="es" className={`${fraunces.variable} ${dmSans.variable}`}>
      <body className="min-h-dvh bg-bg text-text">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
