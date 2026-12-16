import { company, telHref, whatsappHref } from "@/content/site";

/**
 * Sticky contact bar for phones (< 900px): one tap to call, plus WhatsApp once a
 * WhatsApp number is confirmed in content/site.ts — otherwise "Offerte" jumps to the form.
 * Server component: plain links, no JavaScript needed.
 */
export default function MobileCallBar() {
  const wa = whatsappHref();
  if (!company.phone && !wa) return null;

  return (
    <nav className="callbar" aria-label="Schnellkontakt">
      {company.phone && (
        <a className="callbar__btn callbar__btn--call" href={telHref(company.phone)}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="callbar__icon">
            <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1L6.6 10.8Z" />
          </svg>
          <span>Anrufen</span>
        </a>
      )}
      {wa ? (
        <a className="callbar__btn callbar__btn--wa" href={wa} target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="callbar__icon">
            <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3 .78.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Z" />
          </svg>
          <span>WhatsApp</span>
        </a>
      ) : (
        <a className="callbar__btn callbar__btn--quote" href="#kontakt">
          <span>Offerte</span>
          <span aria-hidden="true">→</span>
        </a>
      )}
    </nav>
  );
}
