/**
 * Zentrale Inhalte & Unternehmensdaten.
 *
 * WICHTIG: Hier stehen nur Angaben, die überprüft wurden, oder klar markierte
 * Platzhalter. Bitte Platzhalter (null / "[…]") durch bestätigte Daten ersetzen,
 * bevor die Seite live geht. Siehe README.md → «Inhalte pflegen».
 */

export const company = {
  /** Handelsregister-Name */
  name: "NV Bau GmbH",
  /** Darstellung in der Wortmarke */
  wordmark: "N.V. Bau",
  legalForm: "GmbH",
  street: "Luzernerstrasse 10",
  zip: "6215",
  city: "Beromünster",
  canton: "Luzern",
  cantonShort: "LU",
  country: "Schweiz",
  uid: "CHE-344.388.946",
  /** Koordinaten des Ortes Beromünster (Ortsangabe, nicht Firmenadresse-genau) */
  coordinates: "47.206° N  8.193° E",

  /**
   * Noch NICHT bestätigt → bewusst leer gelassen.
   * Sobald bestätigt, hier eintragen; die Seite blendet die Angaben automatisch ein
   * und das Kontaktformular öffnet dann das E-Mail-Programm mit dieser Adresse.
   */
  email: null as string | null,
  phone: null as string | null,
  website: "nvbau.ch",
} as const;

export type Service = {
  id: string;
  no: string;
  title: string;
  kicker: string;
  text: string;
  points: string[];
  image: string;
  alt: string;
};

/**
 * Leistungsbereiche gemäss Projektbriefing.
 * Bitte mit dem Unternehmen abgleichen und bei Bedarf anpassen/entfernen.
 */
export const services: Service[] = [
  {
    id: "hochbau",
    no: "01",
    title: "Hochbau",
    kicker: "Tragwerk · Rohbau · Struktur",
    text: "Vom ersten Betonelement bis zum fertigen Rohbau: tragende Strukturen, die mit Sorgfalt geplant und mit Präzision umgesetzt werden.",
    points: ["Rohbauarbeiten", "Stahlbeton", "Tragende Bauteile"],
    image: "/images/hochbau-frame.jpg",
    alt: "Rohbau eines mehrgeschossigen Gebäudes mit Betonstruktur",
  },
  {
    id: "tiefbau",
    no: "02",
    title: "Tiefbau",
    kicker: "Aushub · Erdarbeiten · Fundament",
    text: "Alles, was ein Bauwerk trägt, beginnt im Boden. Aushub, Erdbewegung und Vorbereitung des Baugrunds – sauber, kontrolliert, vorausschauend.",
    points: ["Aushub", "Erdarbeiten", "Baugrund"],
    image: "/images/tiefbau-excavator.jpg",
    alt: "Bagger bei Erdarbeiten vor einer Berglandschaft",
  },
  {
    id: "baumeister",
    no: "03",
    title: "Baumeister­arbeiten",
    kicker: "Beton · Mauerwerk · Schalung",
    text: "Das klassische Handwerk des Bauens: Beton, Mauerwerk und Schalung, ausgeführt mit Erfahrung im Detail und Respekt vor dem Material.",
    points: ["Betonarbeiten", "Mauerwerk", "Schalungsbau"],
    image: "/images/baumeister-concrete.jpg",
    alt: "Frischbeton wird über eine Rinne eingebracht",
  },
  {
    id: "umbau",
    no: "04",
    title: "Umbau",
    kicker: "Bestand · Anpassung · Erweiterung",
    text: "Bestehende Gebäude neu denken: Wände versetzen, Räume öffnen, Strukturen verstärken – mit Rücksicht auf das, was bleibt.",
    points: ["Umbauten", "Durchbrüche", "Abstützungen"],
    image: "/images/umbau-interior.jpg",
    alt: "Innenraum im Umbau mit Stahlstützen",
  },
  {
    id: "sanierung",
    no: "05",
    title: "Renovation & Sanierung",
    kicker: "Substanz · Werterhalt · Erneuerung",
    text: "Bausubstanz erhalten und erneuern. Schäden erkennen, fachgerecht beheben und Gebäude für die nächsten Jahrzehnte vorbereiten.",
    points: ["Renovation", "Sanierung", "Instandsetzung"],
    image: "/images/sanierung-wall.jpg",
    alt: "Verwitterte Wand mit freigelegtem Mauerwerk unter dem Putz",
  },
];

export type ProjectSlot = {
  slot: string;
  category: string;
  image: string;
  alt: string;
};

/**
 * Referenz-Platzhalter. Es handelt sich NICHT um NV-Bau-Projekte, sondern um
 * Stimmungsbilder. Für echte Referenzen: Bild, Titel, Ort, Jahr, Leistung ergänzen.
 */
export const projectSlots: ProjectSlot[] = [
  { slot: "01", category: "Hochbau", image: "/images/work-rebar-mesh.jpg", alt: "Stimmungsbild: Armierung auf einer Baustelle" },
  { slot: "02", category: "Tiefbau", image: "/images/work-excavator.jpg", alt: "Stimmungsbild: Bagger bei Aushubarbeiten" },
  { slot: "03", category: "Baustelle", image: "/images/work-aerial.jpg", alt: "Stimmungsbild: Grossbaustelle aus der Luft" },
  { slot: "04", category: "Rohbau", image: "/images/work-site.jpg", alt: "Stimmungsbild: Baustelle von oben" },
  { slot: "05", category: "Infrastruktur", image: "/images/work-dusk.jpg", alt: "Stimmungsbild: Baukräne in der Abenddämmerung" },
];

export const process = [
  {
    no: "01",
    title: "Planung",
    text: "Gutes Bauen beginnt am Plan. Wer die Aufgabe versteht, trifft auf der Baustelle die richtigen Entscheidungen.",
    image: "/images/process-plan.jpg",
    alt: "Person prüft einen Bauplan",
  },
  {
    no: "02",
    title: "Präzision",
    text: "Masse, Achsen, Höhen. Was am Anfang genau ist, bleibt es bis zum Schluss.",
    image: "/images/process-stairs.jpg",
    alt: "Präzise Betontreppe mit klaren Schatten",
  },
  {
    no: "03",
    title: "Vorbereitung",
    text: "Material, Maschinen und Abläufe stehen bereit, bevor sie gebraucht werden.",
    image: "/images/process-rebar.jpg",
    alt: "Gebündelter Bewehrungsstahl",
  },
  {
    no: "04",
    title: "Ausführung",
    text: "Handwerk mit Verantwortung: konzentriert, sicher und im Takt der Baustelle.",
    image: "/images/process-steel.jpg",
    alt: "Arbeiter an einer Stahlbewehrung",
  },
  {
    no: "05",
    title: "Abschluss",
    text: "Saubere Übergaben und Oberflächen, die zeigen, mit welcher Sorgfalt gearbeitet wurde.",
    image: "/images/process-finish.jpg",
    alt: "Fertige Betonfassade vor blauem Himmel",
  },
  {
    no: "06",
    title: "Qualität",
    text: "Qualität ist kein Schritt am Ende, sondern eine Haltung, die jeden Schritt begleitet.",
    image: "/images/intro-facade.jpg",
    alt: "Rhythmische Betonfassade",
  },
];

export const nav = [
  { id: "leistungen", label: "Leistungen" },
  { id: "aufbau", label: "Aufbau" },
  { id: "referenzen", label: "Referenzen" },
  { id: "arbeitsweise", label: "Arbeitsweise" },
  { id: "unternehmen", label: "Unternehmen" },
  { id: "kontakt", label: "Kontakt" },
] as const;
