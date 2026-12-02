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
  website: "nvbau.ch",
} as const;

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
    alt: "Mitarbeiter von N.V. Bau bricht mit dem Spitzhammer eine alte Betonleitung auf",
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
    image: "/images/real/bagger-granitmauer.jpg",
    alt: "Kleinbagger von N.V. Bau vor einer neu gesetzten Granit-Blocksteinmauer",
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
    alt: "Lange Gabionenmauer mit Betontreppe und neuem Geröllstreifen an einem Hang",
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

/** Vorher / Nachher – gleiche Liegenschaft (Fotos: N.V. Bau) */
export const beforeAfter = {
  before: { image: "/images/real/vorher-hang.jpg", alt: "Vorher: verwilderter Hang mit alter Steintreppe" },
  after: { image: "/images/real/nachher-gabionen.jpg", alt: "Nachher: Gabionenmauer, neue Treppe und Terrasse" },
};

export const process = [
  {
    no: "01",
    title: "Besichtigung",
    text: "Wir schauen uns das Grundstück vor Ort an, hören zu und klären, was der Boden, der Hang und das Budget zulassen.",
    image: "/images/process-plan.jpg",
    alt: "Person prüft einen Plan",
  },
  {
    no: "02",
    title: "Präzision",
    text: "Höhen, Gefälle, Fluchten. Was am Anfang genau eingemessen ist, bleibt es bis zum Schluss.",
    image: "/images/process-stairs.jpg",
    alt: "Präzise Betontreppe mit klaren Schatten",
  },
  {
    no: "03",
    title: "Vorbereitung",
    text: "Maschinen, Material und Abläufe stehen bereit, bevor der Bagger das erste Mal ansetzt.",
    image: "/images/real/aushub-start.jpg",
    alt: "Kleinbagger beginnt mit dem Aushub in einem Garten",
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

export const nav = [
  { id: "leistungen", label: "Leistungen" },
  { id: "einsatz", label: "Im Einsatz" },
  { id: "referenzen", label: "Referenzen" },
  { id: "aufbau", label: "Aufbau" },
  { id: "arbeitsweise", label: "Arbeitsweise" },
  { id: "unternehmen", label: "Unternehmen" },
  { id: "kontakt", label: "Kontakt" },
] as const;
