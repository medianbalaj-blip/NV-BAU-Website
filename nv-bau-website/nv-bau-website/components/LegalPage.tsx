import Link from "next/link";
import { company } from "@/content/site";
import LegalMotion from "@/components/LegalMotion";

export default function LegalPage({ title, eyebrow, children }: { title: string; eyebrow: string; children: React.ReactNode }) {
  return (
    <>
      <header className="legal-head">
        <div className="shell legal-head__row">
          <Link href="/" className="wordmark wordmark--dark" aria-label={`${company.name} – Startseite`}>
            <span className="wordmark__nv">N.V.</span>
            <span className="wordmark__bau">Bau</span>
          </Link>
          <Link href="/" className="link mono">
            ← Zur Startseite
          </Link>
        </div>
      </header>
      <main id="main" className="legal section--light">
        <div className="shell legal__inner">
          <span className="eyebrow mono">{eyebrow}</span>
          <h1 className="display legal__title">{title}</h1>
          <div className="legal__body">{children}</div>
        </div>
      </main>
      <LegalMotion />
    </>
  );
}
