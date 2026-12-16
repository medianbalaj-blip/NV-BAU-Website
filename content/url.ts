/**
 * Canonical base URL without trailing slash (set NEXT_PUBLIC_SITE_URL on Vercel).
 * Kept apart from content/site.ts, which exports a `process` (the work steps) that
 * would shadow Node's `process` there.
 */
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://nvbau.ch").replace(/\/+$/, "");
