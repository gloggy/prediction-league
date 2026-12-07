import type { Metadata, Viewport } from "next";
import { Heebo } from "next/font/google";
import "./globals.css";
import { APP_NAME } from "@/lib/constants";
import { SWRegister } from "@/components/SWRegister";

// Heebo — the app's typeface, self-hosted at build via next/font (no runtime
// Google fetch, no layout shift). The full weight range is what gives headings
// (800/900) a real, designed contrast against body text (400). Exposed as a CSS
// variable consumed by Tailwind's font-sans (see tailwind.config.ts).
const heebo = Heebo({
  subsets: ["hebrew", "latin"],
  weight: ["400", "500", "700", "800", "900"],
  variable: "--font-heebo",
  display: "swap",
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: "משחק הניחושים של החבר'ה. רק תחליט - ושגר תחזית.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: APP_NAME },
  formatDetection: { telephone: false },
  openGraph: {
    title: `${APP_NAME} 👑 — משחק הניחושים של החבר'ה`,
    description: "חוזים מה יקרה במציאות, צוברים נקודות, ומגלים מי הכי חד. דקה ביום.",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#0a0e1f",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl" className={heebo.variable} suppressHydrationWarning>
      <body className="min-h-dvh">
        {/* Restore saved theme + sidebar state before paint (no flash). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var d=document.documentElement;if(localStorage.getItem('amarti-theme')==='light')d.classList.add('light');if(localStorage.getItem('amarti-sidebar')==='closed')d.classList.add('sidebar-collapsed')}catch(e){}",
          }}
        />
        {children}
        <SWRegister />
      </body>
    </html>
  );
}
