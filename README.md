# N.V. Bau — Website

Faqe interneti premium për **N.V. Bau** — Tiefbau & Gartenbau, Kornaustrasse 11, 9430 St. Margrethen (SG).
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
   git commit -m "N.V. Bau website"
   git branch -M main
   git remote add origin https://github.com/<user>/<repo>.git
   git push -u origin main
   ```
3. Te [vercel.com/new](https://vercel.com/new) → **Import** repository-n. Vercel e njeh vetë Next.js-in
   (Build Command: `next build`, Output: automatik). Nuk duhet asnjë ndryshore mjedisi (environment variable).
4. Opsionale: vendos `NEXT_PUBLIC_SITE_URL` (p.sh. `https://nvbau.ch`) nëse domeni përfundimtar është ndryshe nga `https://nvbau.ch`.
   Përdoret vetëm për sitemap, robots dhe meta-tags.

`node_modules`, `.next`, `.vercel` dhe skedarët `.env*` janë në `.gitignore` dhe nuk ngarkohen.

### Formulari i kontaktit (Resend)

Formulari dërgon kërkesat përmes `app/api/anfrage/route.ts` me [Resend](https://resend.com).
Vendos në Vercel (shih `.env.example`): `RESEND_API_KEY`, `CONTACT_FROM` (dërgues në një domen të verifikuar te Resend,
p.sh. `N.V. Bau Website <anfrage@nvbau.ch>`) dhe opsionalisht `CONTACT_TO`. Pa këto, formulari i thotë vizitorit
sinqerisht që dërgimi online nuk është i disponueshëm dhe ofron e-mail/telefon — nuk shfaq kurrë sukses të rremë.

### Të dhëna që presin konfirmim (`content/site.ts`)

- `company.whatsapp` — numri WhatsApp (vetëm shifra, p.sh. `41764107943`); shfaq butonin WhatsApp në shiritin mobil.
- `trust` — viti i themelimit, vlerësimi Google, sigurimi: shfaqen vetëm kur plotësohen (`null` = i fshehur).
- `legalForm`, `uid` — seksioni «Handelsregister» në Impressum shfaqet vetëm kur plotësohen.

## Përmbajtja — çfarë duhet plotësuar

Të gjitha të dhënat e firmës janë në një vend: **`content/site.ts`**.

| Fusha | Gjendja | Burimi |
|---|---|---|
| Emri «N.V. Bau», kontakti Nuredin Maliqi | ✅ | kartëvizita |
| Adresa: Kornaustrasse 11, 9430 St. Margrethen | ✅ | kartëvizita |
| Telefon +41 76 410 79 43 · E-mail nvbau9430@gmail.com | ✅ | kartëvizita |
| Shërbimet (Tiefbau: Abbruch/Aushub, Werkleitungen, Baggerarbeiten · Gartenbau: Gartengestaltung, Gartenpflege, Hecken-/Baumbeschnitt, Pflästerungen, Belagsarbeiten) | ✅ | kartëvizita |
| Fotot e referencave | ✅ foto reale të firmës (17 të përzgjedhura) | firma |
| Forma juridike, UID | ❌ `null` → në Impressum shfaqet «[folgt]» | regjistri tregtar (zefix.ch) |

- Formulari i kontaktit dërgon kërkesën online (shih «Formulari i kontaktit» më lart); programi i e-mailit ofrohet vetëm si alternativë.
- **UID-ja e vjetër (CHE-344.388.946, «NV Bau GmbH», Beromünster) u hoq:** i përket me shumë gjasë një firme tjetër.
  Nuk u gjet asnjë regjistrim për «N.V. Bau» në St. Margrethen. Nëse firma është e regjistruar, vendosni `legalForm` dhe `uid`.
- **Fotot reale:** origjinalet janë në `assets/photos/`; `public/images/` mban kopjet me ngjyrën e faqes (shih «Fotot» më poshtë).
  Projektet: `content/site.ts → projects`, Vorher/Nachher: `beforeAfter`.
- **Foto e rajonit:** `public/images/region/rheintal-bodensee.jpg` — Asurnipal, Wikimedia Commons, **CC BY-SA 4.0**
  (atribuimi shfaqet te Unternehmen dhe në Impressum; mos e hiqni).
- **Datenschutz** (`app/datenschutz/page.tsx`) është shabllon dhe duhet kontrolluar juridikisht para publikimit.
- Logoja origjinale ndodhet në `public/brand/` (e pandryshuar; vetëm një version i prerë nga hapësira e bardhë).

## Struktura

```
app/                 faqet (/, /impressum, /datenschutz), stilet globale, sitemap, robots
components/          seksionet: Hero, Intro, Services, Structure3D, Interlude, Projects, Process, Company, Contact, Footer, Nav …
content/site.ts      ✱ të gjitha tekstet dhe të dhënat e firmës
lib/                 GSAP setup, animacione të ripërdorshme (reveal/parallax), skena 3D, smooth scroll
assets/photos/       fotot origjinale (burimi — mos i ndryshoni kopjet në public/ me dorë)
public/images/       fotot e gatshme (nga `npm run photos`; next/image i jep në AVIF/WebP)
scripts/             grade-photos.mjs — ngjyra e faqes + foto për rrjetet sociale (og.jpg)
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

- `lib/serviceScene.ts` + `components/Services3D.tsx` — **«Im Einsatz»**: një kantier i vetëm që tregon të gjitha
  shërbimet me scroll: Abbruch (pllaka e vjetër thyhet dhe pjesët fluturojnë në kontejner) → Aushub (bageri hap kanalin,
  dheu grumbullohet) → Werkleitungen (tubat portokalli/jeshil/blu dhe pusetja ulen në kanal, pastaj mbushet) →
  Gartengestaltung (kosha gabionësh mbushen me gurë, shkallë blloku) → Pflästerung (shtresë zhavorri, blloqe graniti,
  pllaka rresht pas rreshti) → Rasen/Hecken/Baum (rasti shtrihet me rrotulla, gardhi i gjelbër pritet, pema krasitet,
  kositësja lë shirita). Punëtorët me ngjyrat e N.V. Bau lëvizin te puna aktuale.
  **Cilësia kinematografike (si filmi i ndërtimit):** dron hyrës mbi një lagje me vila, kodra dhe male në horizont,
  qiell me gradient që ndriçon skenën (IBL), dielli mëngjes → mesditë → orë e artë → muzg, GTAO + bloom + SMAA
  (desktop, me cilësi adaptive), tekstura procedurale (dhé, zhavorr, beton me çarje, dërrasa druri) me normal-map,
  era në pemë dhe gardhe, reflekse mbi xhama, bager i detajuar (kabinë, cilindra, kova me dhëmbë), kamion i firmës,
  barriera kuq-bardhë rreth kanalit, Rüttelplatte, pluhur dhe dhé që fluturon, sprinklera në orën e artë, dhe në
  finale dritaret e shtëpisë dhe dritat e kopshtit ndizen një nga një. Letterbox + tituj kinematografikë.
  **Niveli «award» (Awwwards/FWA):** kalim kinematografik me shader (color grading, vinjetë, film grain, aberracion
  kromatik në skaje, rrezatim drite në çdo ndryshim hapi), hyrje «plan → realitet» (pamja nis si blueprint me rrjetë dhe
  zhvillohet rrethore në foto), rack focus (depth of field që ndjek subjektin), bar i vërtetë me shader (~70k fije në
  desktop, 14k në celular) që lëviz nga era, rritet ku bie rasti dhe përkulet në shirita pas kositjes, lens flare te
  dielli, pluhur i ngrohtë që noton në dritë, kamerë me sustë (inerci pa tejkalim), hover me emrat e elementeve.
  Cilësia adaptive heq me radhë: DOF → AO → bloom → rezolucion.
- `lib/cinema.ts` — mjetet e përbashkëta «kinema» për të dy filmat 3D: grading + film grain + vinjetë + aberracion,
  rreze dielli volumetrike (god rays në ekran), re me shader (fbm) që lëvizin dhe ndriçohen nga dielli, lens flare,
  kamerë me sustë, bar me shader. Filmi i ndërtesës (`constructionScene.ts`) i përdor tani të gjitha: rack focus
  (i cekët brenda sallonit), rrezatim drite në çdo fazë, re, rreze, lens flare, pluhur i ngrohtë në dritë (edhe brenda
  apartamentit) dhe bar i vërtetë në kopshtin e finales.
- **Stili «Realistisch» (i parazgjedhur) / «Modell»:** të dy filmat 3D shfaqen si maketë arkitekture prej «balte»
  (tone të bardha mat, AO, dritë studioje, tilt-shift; vetëm ngjyrat theksuese mbeten) — ose realisht. Ndërprerësi
  «Darstellung» ndodhet nën listën e hapave në të dy seksionet dhe ruhet në `localStorage` (`nv-3d-look-v2`).
  Kodi: `createStyle()` në `lib/cinema.ts`.
- `components/BeforeAfter.tsx` — krahasim Vorher/Nachher: ndarja lëviz vetë gjatë scroll-it, pastaj mund të tërhiqet.

- `lib/constructionScene.ts` (v3): filmi 3D me 5 kapituj — Bauplan (vija blueprint) → Bau (ndërtimi) → Röntgen/Schnitt (x-ray + prerje) → Explosion → Finale në muzg.
  - **Ndërtimi realist me elemente të parafabrikuara:** pilota që ngulen me goditje, membranë, rrjeta armature,
    pllaka bazë e derdhur, kolona me pllaka çeliku, mure bërthame, trarë, pllaka «hollow-core», fasadë me njësi
    alumini + xham + parapet, ballkone, çati me impiante dhe panele diellore.
  - **Fizika e ngritjes:** elementet ulen me vinç (litarë, lëkundje kur varen, frenim para kontaktit, «settle» i amortizuar).
  - **Dritë dhe atmosferë:** qiell me gradient që ndriçon edhe skenën (IBL), dielli lëviz mëngjes → mesditë → muzg,
    AgX tone mapping, hije, ambient occlusion (GTAO), bloom i lehtë dhe SMAA (desktop), mjegull në thellësi.
  - **Ambienti:** fshat zviceran (shtëpi me suva, dritare me grila, çati me tjegulla), pyll, rrugë, trotuare,
    ndriçim rrugor. Shtëpitë, pemët dhe shtyllat vendosen automatikisht jashtë vijës së shikimit të kamerës.
  - **Kamera:** 24 kuadro (establishing, tracking, low-angle, fly-through mes kolonave, close-up, orbitë finale),
    një lëvizje e vazhdueshme «dolly» me fov që ndryshon.
  - **Rezidenca luksoze (`lib/luxuryWorld.ts`):** pas fasadës, çdo kat mobilohet pjesë pas pjese (dysheme lisi,
    tavan me drita, divan në formë L, tavolinë mermeri, kuzhinë me ishull mermeri dhe stola, tavolinë ngrënieje me
    6 karrige dhe llamba sferike, dhomë gjumi, studio me bibliotekë, bimë, tablo, perde). Në muzg dritat ndizen kat
    pas kati. Fasada ka shtylla qoshesh prej travertini, lamela druri, ballkone guri dhe strehë hyrjeje. Në çati ka
    tarracë me pishinë, pergolë dhe shezlongë.
  - **Kopshti dhe lagjja:** pishinë me kuvertë druri, portë që hapet, rrugë hyrjeje graniti, dy makina (njëra hyn
    nga rruga), gardh me gardh të gjelbër, palma, selvi, ullinj dhe drita kopshti. Rreth saj është një lagje me vila
    moderne përgjatë rrugëve: kate të zhvendosura, xham, grila druri, pishina, gardhe të gjelbra, makina, palma dhe
    ndriçim rrugor. Vilat dhe pemët vendosen jashtë vijës së shikimit të kamerës.
  - **Finalja:** dron mbi lagje → zoom drejt pronës → orbitë rreth vilës → mbërritja (porta hapet, makina hyn, dyert
    e hyrjes rrëshqasin) → kamera hyn në sallon → kuzhinë → tavolinë ngrënieje → del jashtë → hero shot në muzg.
    Gjatë finales shfaqen shirita «letterbox» dhe tituj kinematografikë për çdo pamje (`BEATS` te `Structure3D.tsx`).
  - **Lëvizje e vazhdueshme (shader):** era në pemë, palma dhe gardhe të gjelbra, perde që lëvizin lehtë, refleks drite që
    kalon mbi xhamat, ujë pishine që valëzohet, kamera që «noton» si dron.
  - **Drita:** kat pas kati me dridhje të shkurtër, dhomë pas dhome gjatë turit brenda (sallon → kuzhinë → ngrënie),
    oxhak dhe qirinj që dridhen, drita kopshti dhe lagjeje që ndizen me radhë, fenerë makinash në muzg.
  - **Jetë në kantier:** punëtorë me jelek dhe helmetë në katin ku punohet, kamion betoni (kazani rrotullohet)
    që hyn për derdhjen, kamion me elemente fasade, makina që qarkullojnë në rrugë.
  - **Cilësi adaptive:** skena mat kohën reale të kuadrove; nëse kompjuteri është i ngadaltë, heq me radhë AO,
    bloom dhe rezolucionin, që scroll-i të mbetet i rrjedhshëm.
  - Elementet strukturore janë «instanced» (një draw call për çdo lloj elementi). Etiketat HTML janë të lidhura me pika 3D.
- Animacionet «vetëm një herë» përdorin `toggleActions: "play none none none"` dhe jo `once: true`, sepse `once`
  e fshin trigger-in gjatë një refresh-i dhe GSAP hedh gabim kur faqja hapet në mes të scroll-it.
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

Të gjitha fotot janë të N.V. Bau, përveç luftbildit të Rheintal-it (Wikimedia Commons, CC BY-SA 4.0, i prerë).

Foto e re ose e ndryshuar:

1. Vendoseni origjinalin në `assets/photos/real/` (JPG).
2. `npm run photos` — krijon në `public/images/` kopjen me ngjyrën e faqes (pa filtër CSS në shfletues),
   `real/hero-umgebung.jpg` për Hero-n dhe `og.jpg` (1200×630) për Google/WhatsApp/Facebook.
3. Shtoni shtegun në `content/site.ts` me një `alt` që përshkruan saktë çfarë shihet në foto.

Vorher/Nachher: fotot janë nga kënde të ndryshme, prandaj shfaqen krah për krah (jo me rrëshqitës).
