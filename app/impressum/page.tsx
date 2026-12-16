import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import Footer from "@/components/Footer";
import { company, telHref } from "@/content/site";

export const metadata: Metadata = { title: "Impressum", alternates: { canonical: "/impressum" } };

export default function Impressum() {
  return (
    <>
      <LegalPage title="Impressum" eyebrow="(Rechtliches)">
        <section>
          <h2>Verantwortlich für den Inhalt</h2>
          <p>
            {company.name}
            <br />
            {company.contact}
            <br />
            {company.street}
            <br />
            {company.zip} {company.city}
            <br />
            {company.country}
          </p>
        </section>
        <section>
          <h2>Kontakt</h2>
          <p>
            {company.email && (
              <>
                E-Mail: <a href={`mailto:${company.email}`}>{company.email}</a>
                <br />
              </>
            )}
            {company.phone && (
              <>
                Telefon: <a href={telHref(company.phone)}>{company.phone}</a>
              </>
            )}
          </p>
        </section>
        {/* Erscheint erst, wenn Rechtsform bzw. UID in content/site.ts bestätigt eingetragen sind. */}
        {(company.legalForm || company.uid) && (
          <section>
            <h2>Handelsregister</h2>
            <p>
              {company.legalForm && <>Rechtsform: {company.legalForm}</>}
              {company.legalForm && company.uid && <br />}
              {company.uid && <>UID: {company.uid}</>}
            </p>
          </section>
        )}
        <section>
          <h2>Haftungsausschluss</h2>
          <p>
            Die Inhalte dieser Website wurden mit Sorgfalt erstellt. Für die Richtigkeit, Vollständigkeit und Aktualität
            der Inhalte kann jedoch keine Gewähr übernommen werden. Für Inhalte externer Links sind ausschliesslich deren
            Betreiber verantwortlich.
          </p>
        </section>
        <section>
          <h2>Bildnachweis</h2>
          <p>
            Baustellen- und Referenzfotos: {company.name}.
            <br />
            Luftbild St. Galler Rheintal / Bodensee: Asurnipal, Wikimedia Commons, Lizenz CC BY-SA 4.0
            (commons.wikimedia.org) – zugeschnitten.
            <br />
            3D-Darstellungen sind Visualisierungen und zeigen keine ausgeführten Projekte.
          </p>
        </section>
      </LegalPage>
      <Footer minimal />
    </>
  );
}
