import type { Metadata, Viewport } from "next";
import { Bodoni_Moda, Hanken_Grotesk, JetBrains_Mono } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { Toaster } from "@/components/toaster";
import { THEME_SCRIPT } from "@/components/theme";
import { DEFAULT_HOTEL } from "@/lib/defaults";
import "./globals.css";
import { siteUrl } from "@/lib/site";

// Type system: a high-contrast Didone for display, a warm grotesk for the interface,
// and a mono for codes and receipts.
const sans = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin"], display: "swap" });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], display: "swap" });
const display = Bodoni_Moda({
  variable: "--font-bodoni",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  display: "swap",
});


export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: `${DEFAULT_HOTEL.name} · 3-star hotel in Okota, Lagos`,
    template: `%s · ${DEFAULT_HOTEL.name}`,
  },
  description:
    "A 3-star hotel in Okota, Lagos: 32 rooms, complimentary breakfast, 24-hour electricity, a restaurant, bars, spa and boardroom, and warm Nigerian hospitality. Book direct for our best rate.",
  applicationName: DEFAULT_HOTEL.name,
  appleWebApp: { capable: true, title: DEFAULT_HOTEL.shortName, statusBarStyle: "black-translucent" },
  formatDetection: { telephone: true },
  openGraph: { type: "website", siteName: DEFAULT_HOTEL.name, locale: "en_NG", images: [{ url: "/images/serena/lounge.png", width: 1024, height: 683 }] },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf8f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0d0a" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-NG"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${sans.variable} ${mono.variable} ${display.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col text-sm">
        {children}
        <Toaster />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
