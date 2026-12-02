import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import Footer from "@/components/Footer";
import { company } from "@/content/site";

export const metadata: Metadata = { title: "Impressum" };

export default function Impressum() {
  return (
    <>
      <LegalPage title="Impressum" eyebrow="(Rechtliches)">
        <section>
          <h2>Verantwortlich für den Inhalt</h2>
          <p>
            {company.name}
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
            E-Mail: {company.email ?? <span className="placeholder">[E-Mail-Adresse folgt]</span>}
            <br />
            Telefon: {company.phone ?? <span className="placeholder">[Telefonnummer folgt]</span>}
          </p>
        </section>
        <section>
          <h2>Handelsregister</h2>
          <p>
            Rechtsform: Gesellschaft mit beschränkter Haftung (GmbH)
            <br />
            UID: {company.uid}
            <br />
            Vertretungsberechtigte Person(en): <span className="placeholder">[gemäss Handelsregister ergänzen]</span>
          </p>
        </section>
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
            Fotografien: Unsplash (unsplash.com), verwendet gemäss Unsplash-Lizenz. Es handelt sich um Stimmungsbilder und
            nicht um Projekte der {company.name}.
          </p>
        </section>
      </LegalPage>
      <Footer minimal />
    </>
  );
}
