import type { Metadata, Viewport } from "next";
import { Saira_Semi_Condensed, Urbanist } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const urbanist = Urbanist({
  // Loads first. Other letters come when a name needs them.
  subsets: ["latin"],
  variable: "--font-urbanist",
});
const saira = Saira_Semi_Condensed({
  subsets: ["latin"],
  weight: ["600", "800"],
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
  // Colours reach under the bars of a phone.
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${urbanist.variable} ${saira.variable}`}>
      <body>{children}</body>
    </html>
  );
}
