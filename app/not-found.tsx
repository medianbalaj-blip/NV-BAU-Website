import Link from "next/link";
import LegalMotion from "@/components/LegalMotion";

export default function NotFound() {
  return (
    <main id="main" className="notfound">
      <span className="eyebrow mono">(404)</span>
      <h1 className="display">
        Hier wird <span className="serif-i">noch</span> gebaut.
      </h1>
      <p>Die gesuchte Seite existiert nicht oder wurde verschoben.</p>
      <Link href="/" className="btn btn--light">
        <span>Zur Startseite</span>
        <span className="btn__arrow" aria-hidden="true">
          →
        </span>
      </Link>
      <LegalMotion />
    </main>
  );
}
