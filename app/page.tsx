import SmoothScroll from "@/components/SmoothScroll";
import Loader from "@/components/Loader";
import Cursor from "@/components/Cursor";
import Nav from "@/components/Nav";
import Hero from "@/components/Hero";
import Intro from "@/components/Intro";
import Services from "@/components/Services";
import Structure3D from "@/components/Structure3D";
import Services3D from "@/components/Services3D";
import BeforeAfter from "@/components/BeforeAfter";
import Interlude from "@/components/Interlude";
import Projects from "@/components/Projects";
import Process from "@/components/Process";
import Company from "@/components/Company";
import Contact from "@/components/Contact";
import Footer from "@/components/Footer";
import Motion from "@/components/Motion";
import SectionRail from "@/components/SectionRail";
import Marquee from "@/components/Marquee";
import BoardsTransition from "@/components/BoardsTransition";
import TrustBand from "@/components/TrustBand";
import MobileCallBar from "@/components/MobileCallBar";
import { company, plain, serviceArea, services } from "@/content/site";
import { siteUrl } from "@/content/url";

/**
 * Structured data for local search: the business (with service area and services) and the site.
 * Only confirmed facts — no rating, founding year or opening hours until the client confirms them.
 */
const businessId = `${siteUrl}/#business`;
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "HomeAndConstructionBusiness",
      "@id": businessId,
      name: company.name,
      url: `${siteUrl}/`,
      image: `${siteUrl}/images/og.jpg`,
      logo: `${siteUrl}/icon.png`,
      telephone: company.phone ?? undefined,
      email: company.email ?? undefined,
      description:
        "Tiefbau und Gartenbau aus St. Margrethen: Abbruch, Aushub, Werkleitungen, Baggerarbeiten, Gartengestaltung, Gartenpflege, Pflästerungen und Beläge im St. Galler Rheintal.",
      address: {
        "@type": "PostalAddress",
        streetAddress: company.street,
        postalCode: company.zip,
        addressLocality: company.city,
        addressRegion: company.cantonShort,
        addressCountry: "CH",
      },
      geo: { "@type": "GeoCoordinates", latitude: 47.452, longitude: 9.637 },
      areaServed: [
        ...serviceArea.map((name) => ({ "@type": "City", name })),
        { "@type": "AdministrativeArea", name: company.region },
      ],
      contactPoint: company.phone
        ? { "@type": "ContactPoint", telephone: company.phone, contactType: "customer service", availableLanguage: ["de"] }
        : undefined,
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Leistungen",
        itemListElement: services.map((s) => ({
          "@type": "Offer",
          itemOffered: { "@type": "Service", name: plain(s.title), description: s.text, areaServed: company.region },
        })),
      },
    },
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      url: `${siteUrl}/`,
      name: company.name,
      inLanguage: "de-CH",
      publisher: { "@id": businessId },
    },
  ],
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SmoothScroll />
      <Loader />
      <Cursor />
      <Nav />
      <SectionRail />
      <main id="main" className="home-main">
        <Hero />
        <TrustBand />
        <Intro />
        <Marquee />
        <Services />
        <Services3D />
        <Projects />
        <BeforeAfter />
        <BoardsTransition />
        <Interlude />
        <Structure3D />
        <Process />
        <Company />
        <Contact />
      </main>
      <Footer />
      <MobileCallBar />
      <Motion />
    </>
  );
}
