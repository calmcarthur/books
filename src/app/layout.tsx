import type { Metadata } from "next";
import { Cormorant_Garamond, EB_Garamond } from "next/font/google";
import { Suspense } from "react";
import { NavTracker } from "@/components/BackLink";
import { EditModeProvider } from "@/components/EditMode";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const display = Cormorant_Garamond({
  variable: "--font-display-face",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
});

const body = EB_Garamond({
  variable: "--font-body-face",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: { default: "Cal’s Library", template: "%s · Cal’s Library" },
  description: "A catalogue of books read, owned, and waiting on the shelf.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f6f1e7",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body className="antialiased">
        <Suspense>
          <NavTracker />
        </Suspense>
        <EditModeProvider>
          <SiteHeader />
          <main className="mx-auto w-full max-w-6xl px-4 pb-24 sm:px-8">{children}</main>
          <SiteFooter />
        </EditModeProvider>
      </body>
    </html>
  );
}
