import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { CookieNotice } from "../components/cookie-notice";
import "./globals.css";

const geist = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-geist",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-geist-mono",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#000000",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "WebAssist AI | Grounded website support in one script tag",
    template: "%s | WebAssist AI",
  },
  description:
    "Connect your website, train your assistant on your own policies and FAQs, and answer visitors in Bangla, English, and Banglish without guessing.",
  openGraph: {
    type: "website",
    siteName: "WebAssist AI",
    title: "WebAssist AI | Grounded website support in one script tag",
    description:
      "Answer visitor questions from your own policies in Bangla, English, and Banglish, with citations and instant human handover.",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: "WebAssist AI | Grounded website support in one script tag",
    description:
      "Connect your website, upload your policies, and install one script tag. Grounded replies with zero invented prices.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <body className="bg-[#000000] text-[#FFFFFF] antialiased" suppressHydrationWarning>
        <a href="#main-content" className="skip-link button-sm">
          Skip to content
        </a>
        {children}
        <CookieNotice />
      </body>
    </html>
  );
}
