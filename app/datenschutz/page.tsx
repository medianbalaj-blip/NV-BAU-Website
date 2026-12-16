import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import Footer from "@/components/Footer";
import { company } from "@/content/site";

export const metadata: Metadata = { title: "Datenschutz", alternates: { canonical: "/datenschutz" } };

export default function Datenschutz() {
  return (
    <>
      <LegalPage title="Datenschutz" eyebrow="(Rechtliches)">
        <p className="placeholder-note mono">
          Hinweis: Diese Datenschutzerklärung ist eine Vorlage und muss vor der Veröffentlichung rechtlich geprüft und
          ergänzt werden (revDSG).
        </p>
        <section>
          <h2>Verantwortliche Stelle</h2>
          <p>
            {company.name}, {company.street}, {company.zip} {company.city}, {company.country}.
          </p>
        </section>
        <section>
          <h2>Grundsatz</h2>
          <p>
            Wir bearbeiten Personendaten gemäss dem Schweizer Datenschutzgesetz (DSG). Personendaten werden nur erhoben,
            soweit dies für die Bearbeitung Ihrer Anfrage notwendig ist.
          </p>
        </section>
        <section>
          <h2>Kontaktaufnahme</h2>
          <p>
            Das Kontaktformular dieser Website speichert keine Daten auf einem Server. Ihre Angaben werden lediglich an
            Ihr eigenes E-Mail-Programm übergeben, von dem aus Sie die Nachricht selbst versenden.
          </p>
        </section>
        <section>
          <h2>Hosting</h2>
          <p>
            Diese Website wird bei einem externen Hosting-Anbieter betrieben. Beim Aufruf werden technisch notwendige
            Daten (z.&nbsp;B. IP-Adresse, Zeitpunkt, Browser) in Server-Logfiles verarbeitet.{" "}
            <span className="placeholder">[Anbieter und Serverstandort ergänzen]</span>
          </p>
        </section>
        <section>
          <h2>Cookies &amp; Tracking</h2>
          <p>Diese Website verwendet keine Tracking- oder Marketing-Cookies.</p>
        </section>
        <section>
          <h2>Ihre Rechte</h2>
          <p>
            Sie haben das Recht auf Auskunft, Berichtigung und Löschung Ihrer Personendaten. Wenden Sie sich dazu an die
            oben genannte Adresse.
          </p>
        </section>
      </LegalPage>
      <Footer minimal />
    </>
  );
}
