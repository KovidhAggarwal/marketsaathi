import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter, Noto_Sans_Devanagari, Noto_Sans_Gurmukhi } from "next/font/google";
import "./globals.css";

// Body + UI text.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });

// Headings: a grotesque with a little warmth. Tight tracking is set in globals.css.
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

// Hindi and Punjabi fall through to these. Not preloaded: the browser fetches them only when a page
// actually contains Devanagari or Gurmukhi text (unicode-range).
const devanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  preload: false,
});
const gurmukhi = Noto_Sans_Gurmukhi({
  variable: "--font-gurmukhi",
  subsets: ["gurmukhi"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "MarketSaathi: your marketing partner",
  description:
    "Have a product but don't know marketing? MarketSaathi takes you from zero to your first online sale, step by step.",
};

export const viewport: Viewport = {
  themeColor: "#faf8f5",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body
        className={`${inter.variable} ${bricolage.variable} ${devanagari.variable} ${gurmukhi.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
