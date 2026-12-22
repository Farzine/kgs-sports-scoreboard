import type { Metadata, Viewport } from "next";
import { Saira, Urbanist } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const urbanist = Urbanist({
  subsets: ["latin", "latin-ext"],
  variable: "--font-urbanist",
});
const saira = Saira({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-saira",
});

export const metadata: Metadata = {
  title: { default: "Kite Championship", template: "%s | Kite Championship" },
  description:
    "Live scores, brackets and standings from the Kite Games Studio championship.",
  applicationName: "Kite Championship",
};

export const viewport: Viewport = {
  themeColor: "#050d04",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${urbanist.variable} ${saira.variable}`}>
      <body>{children}</body>
    </html>
  );
}
