import type { Metadata, Viewport } from "next";
import { Archivo, Instrument_Serif, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import "./motion.css";
import "./scenes.css";
import "./signature.css";
import { company } from "@/content/site";
import PageTransition from "@/components/PageTransition";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--f-sans",
  display: "swap",
});

const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--f-serif",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--f-mono",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://nvbau.ch";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${company.name} — Bauunternehmen in ${company.city}`,
    template: `%s — ${company.name}`,
  },
  description:
    "NV Bau GmbH aus Beromünster (LU): Hochbau, Tiefbau, Baumeisterarbeiten, Umbau sowie Renovation und Sanierung – präzise ausgeführt.",
  applicationName: company.name,
  openGraph: {
    type: "website",
    locale: "de_CH",
    siteName: company.name,
    title: `${company.name} — Gebaut, um zu bleiben.`,
    description: "Bauunternehmen in Beromünster, Kanton Luzern.",
    images: [{ url: "/images/hero-concrete.jpg", width: 2400, height: 1600, alt: "Betonarchitektur" }],
  },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true },
  icons: { icon: "/icon.png", apple: "/apple-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#0d0e0c",
  colorScheme: "dark light",
};

/**
 * Runs before first paint: flags whether choreographed motion is allowed, so that
 * elements are only hidden for entrance animations when they will actually animate.
 * Without JS (or with reduced motion), everything is visible by default.
 */
const motionFlag = `(function(){try{var d=document.documentElement;d.classList.add('js');if(window.matchMedia('(prefers-reduced-motion: no-preference)').matches){d.classList.add('motion');if(!sessionStorage.getItem('nv-intro')){d.classList.add('intro');}}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de-CH" className={`${archivo.variable} ${serif.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: motionFlag }} />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Zum Inhalt springen
        </a>
        {children}
        <PageTransition />
      </body>
    </html>
  );
}
