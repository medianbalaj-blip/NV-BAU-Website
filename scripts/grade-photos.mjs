/**
 * Bakes the site's colour grade into the photographs (run: `npm run photos`).
 *
 * Reads the untouched originals from assets/photos/{real,region}/ and writes graded,
 * re-encoded copies to public/images/ — so the browser no longer has to run a CSS
 * `filter` on every large, animated image (a real paint cost on phones while scrolling).
 *
 * Grades mirror the former CSS:
 *   standard  saturate(0.55) contrast(1.06) brightness(0.96)
 *   deep      saturate(0.40) contrast(1.12) brightness(0.78)  (hero only → real/hero-umgebung.jpg)
 *
 * Idempotent: always starts from the originals, never from its own output.
 */
import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "assets", "photos");
const OUT = path.join(ROOT, "public", "images");
const FOLDERS = ["real", "region"];
/** Kept as originals only: not used on the site / licence not documented. */
const SKIP = new Set(["region/rheintal-panorama.jpg"]);
const MAX_EDGE = 1920;

const GRADES = {
  standard: { saturation: 0.55, contrast: 1.06, brightness: 0.96 },
  deep: { saturation: 0.4, contrast: 1.12, brightness: 0.78 },
};
/** Extra outputs with their own grade: [source, output, grade] */
const EXTRA = [["real/umgebung-rasen-fahrzeug.jpg", "real/hero-umgebung.jpg", "deep"]];

async function grade(srcFile, outFile, { saturation, contrast, brightness }) {
  // 1) saturation (own pass, so the order matches CSS: saturate → contrast → brightness)
  const saturated = await sharp(srcFile)
    .rotate() // respect EXIF orientation
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .modulate({ saturation })
    .toBuffer();
  // 2) contrast around mid-grey, then brightness, as one linear map: out = a·in + b
  const a = contrast * brightness;
  const b = 128 * (1 - contrast) * brightness;
  await sharp(saturated).linear(a, b).jpeg({ quality: 82, mozjpeg: true, progressive: true }).toFile(outFile);
}

let count = 0;
for (const folder of FOLDERS) {
  await mkdir(path.join(OUT, folder), { recursive: true });
  for (const name of await readdir(path.join(SRC, folder))) {
    const rel = `${folder}/${name}`;
    if (!/\.jpe?g$/i.test(name) || SKIP.has(rel)) continue;
    await grade(path.join(SRC, rel), path.join(OUT, rel), GRADES.standard);
    count++;
  }
}
for (const [src, out, g] of EXTRA) {
  await grade(path.join(SRC, src), path.join(OUT, out), GRADES[g]);
  count++;
}
// Social share image (Open Graph / JSON-LD): 1200×630, standard grade, cropped from the van shot
{
  const g = GRADES.standard;
  const buf = await sharp(path.join(SRC, "real/umgebung-rasen-fahrzeug.jpg"))
    .rotate()
    .resize(1200, 630, { fit: "cover", position: "centre" })
    .modulate({ saturation: g.saturation })
    .toBuffer();
  await sharp(buf)
    .linear(g.contrast * g.brightness, 128 * (1 - g.contrast) * g.brightness)
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(path.join(OUT, "og.jpg"));
  count++;
}
console.log(`graded ${count} photos → public/images/`);
