import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "@/styles/metagold.css";
import "@/styles/globals.css";
import "@/styles/responsive-contract.css";
import "@/styles/edit-modal-stability.css";
import "@/styles/ui-layout-contract.css";
import GoogleTranslateProvider from "@/components/GoogleTranslateProvider";
import ViewportMetrics from "@/components/ViewportMetrics";
import ZohoSalesIQ from "@/components/ZohoSalesIQ";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  robots: { index: false },
  title: "Primegold5 - Trade With Ease",
  description:
    "Primegold5 blends advanced power with simplicity, offering strong security, 24/7 support, and an intuitive trading platform.",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/dashboard_files/logo.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    shortcut: "/favicon.svg",
    apple: "/dashboard_files/logo.svg",
  },
  keywords: [
    "Primegold5",
    "crypto trading",
    "portfolio management",
    "copy trading",
    "automated trading tools",
    "staking",
    "forex",
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // suppressHydrationWarning: Google Translate (language picker) and browser extensions
    // add attributes to <html>/<body> before React hydrates. This only silences those two
    // elements' own attributes; mismatches deeper in the tree are still reported.
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="icon" type="image/svg+xml" href="/dashboard_files/logo.svg" />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="apple-touch-icon" href="/dashboard_files/logo.svg" />
        <meta name="HandheldFriendly" content="true" />
        <meta name="MobileOptimized" content="width" />
      </head>
      <body suppressHydrationWarning className="inter_b65991a8-module__hDb0IG__variable mori_f26f32d3-module__KmV5nG__variable digitalnumbers_d8613293-module__O5KEpG__variable">
        <Script
          id="zsiqinit"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `window.$zoho=window.$zoho||{};$zoho.salesiq=$zoho.salesiq||{ready:function(){}};`,
          }}
        />
        <Script
          id="zsiqscript"
          strategy="afterInteractive"
          src={`https://salesiq.zohopublic.com/widget?wc=${encodeURIComponent(process.env.NEXT_PUBLIC_ZOHO_SALESIQ_WIDGET_CODE || "siq204029d34d78d2f47da12321a6b674a5a0b6216d2b6e3bc6760c7773daac2ff3")}`}
        />
        <ViewportMetrics />
        <GoogleTranslateProvider />
        <ZohoSalesIQ />
        {children}
      </body>
    </html>
  );
}
