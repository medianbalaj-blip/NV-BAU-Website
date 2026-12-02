import SmoothScroll from "@/components/SmoothScroll";
import Loader from "@/components/Loader";
import Cursor from "@/components/Cursor";
import Nav from "@/components/Nav";
import Hero from "@/components/Hero";
import Intro from "@/components/Intro";
import Services from "@/components/Services";
import Structure3D from "@/components/Structure3D";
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
import { company } from "@/content/site";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "GeneralContractor",
  name: company.name,
  address: {
    "@type": "PostalAddress",
    streetAddress: company.street,
    postalCode: company.zip,
    addressLocality: company.city,
    addressRegion: company.cantonShort,
    addressCountry: "CH",
  },
  url: `https://${company.website}`,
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
        <Intro />
        <Marquee />
        <Services />
        <Structure3D />
        <BoardsTransition />
        <Interlude />
        <Projects />
        <Process />
        <Company />
        <Contact />
      </main>
      <Footer />
      <Motion />
    </>
  );
}
