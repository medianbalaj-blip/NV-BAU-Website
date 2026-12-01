# NV Bau GmbH — Website

Faqe interneti premium për **NV Bau GmbH** (Beromünster, Kanton Luzern).
Gjuha e faqes: **gjermanisht (Zvicër, me «ss» në vend të «ß»)**.

**Teknologjia:** Next.js 16 (App Router) · React 19 · TypeScript · GSAP + ScrollTrigger + SplitText · Lenis (smooth scroll) · Three.js (modeli 3D)

---

## Nisja lokale

```bash
npm install
npm run dev        # http://localhost:3000
```

Build për prodhim:

```bash
npm run build
npm run start
```

Kërkohet Node.js 20.9 ose më i ri.

## Publikimi: GitHub → Vercel

1. Krijo një repository të ri (bosh) në GitHub.
2. Në këtë dosje:
   ```bash
   git init
   git add .
   git commit -m "NV Bau website"
   git branch -M main
   git remote add origin https://github.com/<user>/<repo>.git
   git push -u origin main
   ```
3. Te [vercel.com/new](https://vercel.com/new) → **Import** repository-n. Vercel e njeh vetë Next.js-in
   (Build Command: `next build`, Output: automatik). Nuk duhet asnjë ndryshore mjedisi (environment variable).
4. Opsionale: vendos `NEXT_PUBLIC_SITE_URL` (p.sh. `https://nvbau.ch`) nëse domeni përfundimtar është ndryshe nga `https://nvbau.ch`.
   Përdoret vetëm për sitemap, robots dhe meta-tags.

`node_modules`, `.next`, `.vercel` dhe skedarët `.env*` janë në `.gitignore` dhe nuk ngarkohen.

## Përmbajtja — çfarë duhet plotësuar

Të gjitha të dhënat e firmës janë në një vend: **`content/site.ts`**.

| Fusha | Gjendja | Burimi |
|---|---|---|
| Emri, forma juridike (GmbH) | ✅ e verifikuar | regjistri tregtar (UID) |
| Adresa: Luzernerstrasse 10, 6215 Beromünster | ✅ e verifikuar | onlineinfo.ch (regjistri) |
| UID: CHE-344.388.946 | ✅ e verifikuar | onlineinfo.ch (regjistri) |
| E-mail | ❌ mungon → `email: null` | duhet nga firma |
| Telefon | ❌ mungon → `phone: null` | duhet nga firma |
| Shërbimet (Hochbau, Tiefbau, Baumeisterarbeiten, Umbau, Sanierung) | ⚠️ sipas brief-it, duhen konfirmuar | firma |
| Referencat / projektet | ❌ nuk ka → slot-e të shënuara «Platzhalter» | firma |
| Personat përfaqësues (Impressum) | ❌ placeholder | regjistri tregtar |

- Kur vendosni `email` në `content/site.ts`, formulari i kontaktit hap automatikisht programin e e-mailit me mesazhin e plotësuar,
  dhe e-maili/telefoni shfaqen te Kontakt, Impressum.
- **Projektet:** zëvendësoni `projectSlots` me projekte reale (foto + kategori). Fotot aktuale janë *foto atmosfere* nga Unsplash
  dhe janë shënuar qartë si të tilla në faqe — **nuk janë projekte të NV Bau**.
- **Datenschutz** (`app/datenschutz/page.tsx`) është shabllon dhe duhet kontrolluar juridikisht para publikimit.
- Logoja origjinale ndodhet në `public/brand/` (e pandryshuar; vetëm një version i prerë nga hapësira e bardhë).

## Struktura

```
app/                 faqet (/, /impressum, /datenschutz), stilet globale, sitemap, robots
components/          seksionet: Hero, Intro, Services, Structure3D, Interlude, Projects, Process, Company, Contact, Footer, Nav …
content/site.ts      ✱ të gjitha tekstet dhe të dhënat e firmës
lib/                 GSAP setup, animacione të ripërdorshme (reveal/parallax), skena 3D, smooth scroll
public/images/       fotot (lokale, të optimizuara nga next/image në AVIF/WebP)
public/brand/        logoja origjinale
```

## Animacioni & aksesueshmëria

Sistemi i lëvizjes (GSAP + ScrollTrigger + SplitText + ScrambleText):

- `lib/reveal.ts`: «fjalori» i animacioneve. Vendosni `data-reveal="…"` në çdo element:
  `up`, `blur`, `lines`, `words`, `chars`, `chars-x`, `scramble`, `clip`, `clip-l`, `clip-r`, `clip-c`, `clip-d`,
  `rule`, `rule-v`, `stagger`, `stagger-x`, `pop`. Opsionale: `data-delay`, `data-start`.
  Paralaksë: `data-parallax="8"`, zoom gjatë scroll-it: `data-zoom="1.15"`.
- `components/Motion.tsx`: ndërveprimet globale: `data-magnetic`, `data-tilt`, `data-scramble`,
  `data-velocity` (anim sipas shpejtësisë së scroll-it) dhe efekti «ripple» në klikim.
- `components/PageTransition.tsx`: kalimi mes faqeve (/, /impressum, /datenschutz).
- `components/SectionRail.tsx`: treguesi anësor i kapitujve (desktop). `components/Marquee.tsx`: shiriti i disiplinave.

Momentet kryesore («signature»), stilet në `app/signature.css`:

- Hero: foto hapet si një dritare fasade; kur largoheni, shkronjat e titullit fluturojnë drejt jush në 3D.
- Leistungen: fotot ndërrohen si dërrasa kallëpi («formwork») që bien njëra pas tjetrës.
- Aufbau: dita kalon nga mëngjesi në muzg; ndërtesa e përfunduar ndez dritaret.
- Interlude: rreshtat e tekstit vijnë nga thellësia dhe kalojnë pranë shikuesit.
- Referenzen: shirit filmi i lakuar në 3D + mbivendosje «blueprint» kur kaloni maus-in.
- Arbeitsweise: numëruesi rrotullohet si tabelë stacioni (split-flap).
- Kontakt: shkronjat e «Bauen wir» bashkohen nga copa të shpërndara; në footer shkronjat ngrihen si kate.
- Kursor CAD (desktop): vija udhëzuese dhe koordinata te hero dhe modeli 3D.
- Më shumë detaje: shkronjat e hero-s ngrihen pranë maus-it, vijë matjeje te Haltung, valë shkronjash te
  Leistungen, fjalë gjigante në sfond te Referenzen, hapat «shtrihen» si fletë te Arbeitsweise,
  vizore shkalle (M 1:500 → 1:1) te Interlude, logoja rrotullohet në 3D, shigjeta te lidhjet e footer-it.
- Raundi 5: deklarata «Haltung» ngulet në ekran gjatë leximit (desktop), shenja vizatimi lundruese
  (`components/Floaters.tsx`), rrjeta kolonash me puls drite (`components/SectionGrid.tsx`), dritë kursori
  që zbulon rrjetën «blueprint» (`data-spotlight`), numra gjigantë te Leistungen, titujt lëvizin anash
  (`data-drift`), badge rrotullues te Kontakt (`components/RotatingBadge.tsx`), kartat te Referenzen
  hapen si derë në celular, lidhjet e menysë magnetike, dhe faqet Impressum/Datenschutz/404 janë të animuara
  (`components/LegalMotion.tsx`).

3D (Three.js, pa skedarë modelesh, gjithçka procedurale):

- `lib/structureScene.ts`: skena «Schicht für Schicht». Beton me teksturë dhe normal-map, armaturë, xham,
  dhe vinç ndërtimi që e ul çatinë në vend. Kamera kinematografike, pluhur në dritë, hije të buta.
  Etiketat HTML janë të lidhura me pika 3D.
- `lib/heroScene.ts`: skeleti strukturor i ndërtesës në hero, i vizatuar kat pas kati.
- Të dyja ngarkohen me vonesë (lazy) dhe renderojnë vetëm kur janë të dukshme. Kanë cilësime më të lehta në celular.
  Me «reduced motion» shfaqet një kuadër statik, dhe pa WebGL një vizatim SVG ose asgjë.

- Hyrje kinematografike (vetëm një herë për sesion; mund të anashkalohet me klik/tastierë).
- `prefers-reduced-motion`: të gjitha animacionet, smooth scroll dhe pin-et çaktivizohen; përmbajtja shfaqet statike dhe e plotë.
- Modeli 3D ngarkohet vetëm kur afrohet seksioni (code-splitting), renderon vetëm kur është i dukshëm,
  dhe ka zëvendësim statik SVG kur WebGL nuk mbështetet.
- Navigim me tastierë, «skip link», fokus i dukshëm, menu me fokus-trap dhe `Esc`.
- Kursori i personalizuar vetëm në desktop me maus.

## Fotot

Fotot janë nga [Unsplash](https://unsplash.com) (Unsplash License — përdorim falas komercial, pa atribuim të detyrueshëm).
Kur të ketë fotografi reale të NV Bau, zëvendësoni skedarët në `public/images/` me të njëjtin emër, ose ndryshoni shtigjet në `content/site.ts`.
