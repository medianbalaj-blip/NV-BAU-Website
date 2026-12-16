/**
 * Zentrale Inhalte & Unternehmensdaten.
 *
 * Quelle der Firmendaten: Visitenkarte von N.V. Bau (Name, Kontakt, Adresse, Leistungen).
 * Rechtsform und UID sind noch nicht bestätigt → bewusst leer (null) und auf der Seite
 * als «folgt» markiert. Siehe README.md → «Inhalte pflegen».
 */

export const company = {
  /** Name gemäss Visitenkarte */
  name: "N.V. Bau",
  /** Darstellung in der Wortmarke */
  wordmark: "N.V. Bau",
  /** Rechtsform – noch nicht bestätigt */
  legalForm: null as string | null,
  /** Ansprechperson gemäss Visitenkarte («Maliqi Nuredin») */
  contact: "Nuredin Maliqi",
  street: "Kornaustrasse 11",
  zip: "9430",
  city: "St. Margrethen",
  canton: "St. Gallen",
  cantonShort: "SG",
  region: "St. Galler Rheintal",
  country: "Schweiz",
  /** UID – noch nicht bestätigt */
  uid: null as string | null,
  /** Koordinaten des Ortes St. Margrethen (Ortsangabe, nicht adressgenau) */
  coordinates: "47.452° N  9.637° E",
  email: "nvbau9430@gmail.com" as string | null,
  phone: "+41 76 410 79 43" as string | null,
  /**
   * WhatsApp-Nummer, nur Ziffern im internationalen Format (z. B. "41764107943").
   * Erst eintragen, wenn bestätigt ist, dass die Nummer WhatsApp nutzt – sonst null lassen.
   */
  whatsapp: null as string | null,
  website: "nvbau.ch",
} as const;

/** Text ohne weiche Trennstriche (&shy;) – für Metadaten und strukturierte Daten. */
export const plain = (s: string) => s.replace(/­/g, "");

/** `tel:`-Link ohne Leer- und Trennzeichen, z. B. "tel:+41764107943". */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** WhatsApp-Link mit vorausgefüllter Nachricht – oder null, solange keine Nummer bestätigt ist. */
export const whatsappHref = (text = "Grüezi, ich hätte gerne eine Offerte.") =>
  company.whatsapp ? `https://wa.me/${company.whatsapp}?text=${encodeURIComponent(text)}` : null;

/**
 * Vertrauensmerkmale für das Band nach dem Hero.
 * Nur belegte Angaben eintragen – Einträge mit `value: null` werden nicht angezeigt.
 */
export const trust: { label: string; value: string | null }[] = [
  { label: "Einsatzgebiet", value: "St. Galler Rheintal" },
  { label: "Eigene Maschinen", value: "Kleinbagger" },
  { label: "Ansprechperson", value: "Nuredin Maliqi" },
  /** z. B. "Seit 2015" – Gründungsjahr bestätigen */
  { label: "Erfahrung", value: null },
  /** z. B. "4.9 / 5 auf Google" – nur mit echtem Google-Profil */
  { label: "Bewertung", value: null },
  /** z. B. "Betriebshaftpflicht versichert" – bestätigen */
  { label: "Versicherung", value: null },
];

/** Orte im Einsatzgebiet (für Vertrauensband und spätere Ortsseiten). */
export const serviceArea = ["St. Margrethen", "Au", "Heerbrugg", "Widnau", "Rheineck", "Thal", "Altstätten", "Rorschach"];

export type Service = {
  id: string;
  no: string;
  group: "Tiefbau" | "Gartenbau";
  title: string;
  kicker: string;
  text: string;
  points: string[];
  image: string;
  alt: string;
};

/** Leistungen gemäss Visitenkarte (Tiefbau · Gartenbau). Bilder: eigene Baustellen von N.V. Bau. */
export const services: Service[] = [
  {
    id: "abbruch",
    no: "01",
    group: "Tiefbau",
    title: "Abbruch & Aushub",
    kicker: "Tiefbau · Abbruch · Aushub",
    text: "Alte Beläge, Fundamente und Mauern sauber zurückbauen, Material trennen und den Baugrund für das Neue freilegen.",
    points: ["Abbrucharbeiten", "Aushubarbeiten", "Materialtrennung"],
    image: "/images/real/abbruch-spitzhammer.jpg",
    alt: "Mitarbeiter von N.V. Bau bricht mit dem Spitzhammer eine alte Betonummantelung über bestehenden Leitungen auf",
  },
  {
    id: "werkleitungen",
    no: "02",
    group: "Tiefbau",
    title: "Werk­leitungen",
    kicker: "Tiefbau · Kanalisation · Anschlüsse",
    text: "Gräben öffnen, Leitungen und Schächte fachgerecht verlegen, anschliessen und sauber verfüllen – für Abwasser, Sickerleitungen und Hausanschlüsse.",
    points: ["Leitungsbau", "Kontrollschächte", "Hausanschlüsse"],
    image: "/images/real/werkleitungen-kanal.jpg",
    alt: "Neue orange Kanalisationsrohre in einem Graben entlang einer Hausfassade",
  },
  {
    id: "bagger",
    no: "03",
    group: "Tiefbau",
    title: "Bagger­arbeiten",
    kicker: "Tiefbau · Bagger · Erdbewegung",
    text: "Mit dem Kleinbagger auch dort, wo es eng wird: Erdbewegung, Planie und das Versetzen schwerer Blocksteine – präzise und bodenschonend.",
    points: ["Kleinbagger", "Erdbewegung", "Blocksteine versetzen"],
    image: "/images/real/bagger-blocksteine.jpg",
    alt: "Kleinbagger von N.V. Bau setzt Granit-Blocksteine für eine Stützmauer neben einem Wohnhaus",
  },
  {
    id: "gartengestaltung",
    no: "04",
    group: "Gartenbau",
    title: "Garten­gestaltung",
    kicker: "Gartenbau · Mauern · Treppen · Rasen",
    text: "Vom Hang zum nutzbaren Garten: Gabionen- und Blocksteinmauern, Treppen, Geröllflächen und neuer Rasen – geplant als Ganzes.",
    points: ["Gabionenmauern", "Treppen", "Rollrasen"],
    image: "/images/real/gabionen-treppe.jpg",
    alt: "Lange Gabionenmauer mit neuer Betontreppe an einem Hang, davor wird der Geröllstreifen vorbereitet",
  },
  {
    id: "gartenpflege",
    no: "05",
    group: "Gartenbau",
    title: "Garten­pflege & Schnitt",
    kicker: "Gartenbau · Pflege · Hecken · Bäume",
    text: "Rasen, Hecken und Bäume in Form halten: regelmässige Gartenpflege sowie Hecken- und Baumbeschnitt zur richtigen Jahreszeit.",
    points: ["Gartenpflege", "Heckenschnitt", "Baumbeschnitt"],
    image: "/images/real/rasenpflege.jpg",
    alt: "Frisch gemähter Rasen mit Streifenmuster vor einem modernen Wohnhaus",
  },
  {
    id: "belaege",
    no: "06",
    group: "Gartenbau",
    title: "Pfläste­rungen & Beläge",
    kicker: "Gartenbau · Pflästerung · Platten",
    text: "Vorplätze, Zufahrten und Terrassen: Pflästerungen und Plattenbeläge auf tragfähigem Unterbau, mit sauberen Fugen und Gefälle.",
    points: ["Pflästerungen", "Terrassenplatten", "Belagsarbeiten"],
    image: "/images/real/pflaesterung-hof.jpg",
    alt: "Neu gepflästerter Vorplatz mit Granit-Blocksteinmauer vor einem Holzbau",
  },
];

export type Project = {
  slot: string;
  title: string;
  category: string;
  work: string;
  image: string;
  alt: string;
};

/** Eigene Baustellen von N.V. Bau (Fotos: N.V. Bau). Ort/Jahr bei Bedarf ergänzen. */
export const projects: Project[] = [
  {
    slot: "01",
    title: "Hang mit Gabionen",
    category: "Gartengestaltung",
    work: "Gabionenmauer · Treppe",
    image: "/images/real/gabionen-treppe.jpg",
    alt: "Gabionenmauer mit Betontreppe an einem Hang",
  },
  {
    slot: "02",
    title: "Terrasse über dem Garten",
    category: "Belagsarbeiten",
    work: "Platten · Gabionen",
    image: "/images/real/terrasse-gabionen.jpg",
    alt: "Neue Terrasse auf einer Gabionenmauer mit Treppe zum Garten",
  },
  {
    slot: "03",
    title: "Grossformatige Platten",
    category: "Belagsarbeiten",
    work: "Terrassenbelag",
    image: "/images/real/terrasse-platten.jpg",
    alt: "Grossformatige graue Terrassenplatten mit Spiegelung",
  },
  {
    slot: "04",
    title: "Vorplatz & Zufahrt",
    category: "Pflästerung",
    work: "Pflästerung · Blocksteine",
    image: "/images/real/pflaesterung-vorplatz.jpg",
    alt: "Gepflästerter Vorplatz mit Granitmauer und Fahrzeug von N.V. Bau",
  },
  {
    slot: "05",
    title: "Leitungen im Graben",
    category: "Tiefbau",
    work: "Aushub · Werkleitungen",
    image: "/images/real/aushub-leitungen.jpg",
    alt: "Bagger und geöffneter Graben mit freigelegten Leitungen an einer Strasse",
  },
  {
    slot: "06",
    title: "Rollrasen & Kiesrand",
    category: "Gartengestaltung",
    work: "Rasen · Kiesstreifen",
    image: "/images/real/rollrasen-kiesrand.jpg",
    alt: "Neuer Rollrasen mit Kiesstreifen und Randsteinen",
  },
];

/**
 * Vorher / Nachher – gleiche Liegenschaft (Fotos: N.V. Bau).
 * Die Fotos sind aus unterschiedlichen Blickwinkeln aufgenommen, darum werden sie
 * nebeneinander gezeigt (kein Überblend-Regler, der deckungsgleiche Bilder bräuchte).
 */
export const beforeAfter = {
  before: {
    image: "/images/real/vorher-hang.jpg",
    caption: "Baustart: alte Steintreppe, Böschung und erster Aushub",
    alt: "Vorher: Hang mit alter Steintreppe und Kleinbagger beim ersten Aushub neben dem Wohnhaus",
  },
  after: {
    image: "/images/real/nachher-gabionen.jpg",
    caption: "Fertig: Gabionenmauer, Betontreppe und Terrasse mit Geländer",
    alt: "Nachher: Gabionenmauer mit neuer Betontreppe und Terrasse mit Geländer am selben Haus",
  },
};

export const process = [
  {
    no: "01",
    title: "Besichtigung",
    text: "Wir schauen uns das Grundstück vor Ort an, hören zu und klären, was der Boden, der Hang und das Budget zulassen.",
    image: "/images/real/vorher-hang.jpg",
    alt: "Ausgangslage bei der Besichtigung: verwilderter Hang mit alter Steintreppe",
  },
  {
    no: "02",
    title: "Offerte",
    text: "Sie erhalten eine schriftliche Offerte mit klaren Positionen – Höhen, Gefälle und Material sind eingemessen, bevor gebaut wird.",
    image: "/images/real/pflaesterung-vorplatz.jpg",
    alt: "Exakt verlegte Pflästerung mit sauberem Gefälle vor einer Granitmauer",
  },
  {
    no: "03",
    title: "Vorbereitung",
    text: "Maschinen, Material und Abläufe stehen bereit, bevor der Bagger das erste Mal ansetzt.",
    image: "/images/real/aushub-leitungen.jpg",
    alt: "Bagger am geöffneten Graben, Leitungen und Werkzeug liegen bereit",
  },
  {
    no: "04",
    title: "Ausführung",
    text: "Handwerk mit Verantwortung: konzentriert, sicher und mit Rücksicht auf Nachbarn und Bestand.",
    image: "/images/real/gabionen-arbeit.jpg",
    alt: "Mitarbeiter von N.V. Bau bereitet ein Beet neben einer Gabionenmauer vor",
  },
  {
    no: "05",
    title: "Abschluss",
    text: "Saubere Übergabe: Platz geräumt, Flächen gereinigt, alles so, wie es geplant war.",
    image: "/images/real/terrasse-fertig.jpg",
    alt: "Fertige Terrasse mit grossformatigen Platten",
  },
  {
    no: "06",
    title: "Pflege",
    text: "Auf Wunsch bleiben wir: Rasen, Hecken und Bäume werden regelmässig gepflegt und geschnitten.",
    image: "/images/real/umgebung-rasen-fahrzeug.jpg",
    alt: "Gepflegte Umgebung mit Rasen und Fahrzeug von N.V. Bau",
  },
];

/** Hauptnavigation in Kundensprache (Abschnitts-IDs bleiben unverändert). */
export const nav = [
  { id: "leistungen", label: "Leistungen" },
  { id: "referenzen", label: "Referenzen" },
  { id: "arbeitsweise", label: "Ablauf" },
  { id: "unternehmen", label: "Über uns" },
  { id: "kontakt", label: "Kontakt" },
] as const;
