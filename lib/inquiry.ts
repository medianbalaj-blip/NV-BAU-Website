/**
 * Contact-form contract shared by the browser (components/Contact.tsx) and the
 * server endpoint (app/api/anfrage/route.ts), so both validate identically.
 */

export const LIMITS = { name: 120, email: 160, phone: 40, place: 120, message: 4000, topics: 10 } as const;

export type Inquiry = {
  name: string;
  email: string;
  phone: string;
  place: string;
  message: string;
  topics: string[];
  consent: boolean;
};

export type InquiryField = "name" | "email" | "phone" | "place" | "message" | "consent";
export type InquiryErrors = Partial<Record<InquiryField, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[+\d][\d\s/().-]{5,}$/;

/** Returns German, field-specific error messages; an empty object means the inquiry is valid. */
export function validateInquiry(d: Inquiry): InquiryErrors {
  const e: InquiryErrors = {};
  if (!d.name.trim()) e.name = "Bitte geben Sie Ihren Namen an.";
  else if (d.name.length > LIMITS.name) e.name = "Der Name ist zu lang.";

  if (!d.email.trim()) e.email = "Bitte geben Sie Ihre E-Mail-Adresse an.";
  else if (!EMAIL.test(d.email.trim()) || d.email.length > LIMITS.email) e.email = "Bitte prüfen Sie die E-Mail-Adresse.";

  if (d.phone.trim() && (!PHONE.test(d.phone.trim()) || d.phone.length > LIMITS.phone))
    e.phone = "Bitte prüfen Sie die Telefonnummer.";

  if (d.place.length > LIMITS.place) e.place = "Die Ortsangabe ist zu lang.";

  if (d.message.trim().length < 10) e.message = "Bitte beschreiben Sie Ihr Vorhaben in ein paar Worten.";
  else if (d.message.length > LIMITS.message) e.message = `Bitte höchstens ${LIMITS.message} Zeichen.`;

  if (!d.consent) e.consent = "Bitte bestätigen Sie die Datenschutzhinweise.";
  return e;
}

/** Plain-text body used for the e-mail (server) and the mailto fallback (browser). */
export function inquiryText(d: Inquiry): string {
  return [
    `Name: ${d.name}`,
    `E-Mail: ${d.email}`,
    d.phone ? `Telefon: ${d.phone}` : null,
    d.place ? `Ort der Arbeiten: ${d.place}` : null,
    d.topics.length > 0 ? `Bereich: ${d.topics.join(", ")}` : null,
    "",
    d.message,
  ]
    .filter((l): l is string => l !== null)
    .join("\n");
}
