import { company } from "@/content/site";
import { inquiryText, LIMITS, validateInquiry, type Inquiry } from "@/lib/inquiry";

/**
 * POST /api/anfrage — delivers the contact form by e-mail via Resend (https://resend.com).
 *
 * Environment (see .env.example):
 *   RESEND_API_KEY  required to send; without it the endpoint answers 503 "not_configured"
 *                   and the form offers the visitor's mail program / phone instead.
 *   CONTACT_TO      recipient (default: company.email from content/site.ts)
 *   CONTACT_FROM    verified sender, e.g. "N.V. Bau Website <anfrage@nvbau.ch>"
 */

const MIN_FILL_MS = 2500; // humans need longer than this to fill the form
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
/** Best-effort per-instance rate limit (serverless instances do not share memory). */
const hits = new Map<string, number[]>();

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max + 1) : "");

function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

export async function POST(req: Request) {
  let raw: Record<string, unknown>;
  try {
    raw = await req.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  // Spam traps: hidden honeypot field filled in, or form submitted implausibly fast.
  // Answer "ok" so bots learn nothing, but send nothing.
  const startedAt = Number(raw.startedAt);
  if (str(raw.website, 200) || !Number.isFinite(startedAt) || Date.now() - startedAt < MIN_FILL_MS) {
    return Response.json({ ok: true });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (limited(ip)) return Response.json({ error: "rate_limited" }, { status: 429 });

  const data: Inquiry = {
    name: str(raw.name, LIMITS.name).trim(),
    email: str(raw.email, LIMITS.email).trim(),
    phone: str(raw.phone, LIMITS.phone).trim(),
    place: str(raw.place, LIMITS.place).trim(),
    message: str(raw.message, LIMITS.message).trim(),
    topics: Array.isArray(raw.topics)
      ? raw.topics.filter((t): t is string => typeof t === "string").slice(0, LIMITS.topics).map((t) => t.slice(0, 60))
      : [],
    consent: raw.consent === true,
  };
  const fields = validateInquiry(data);
  if (Object.keys(fields).length) return Response.json({ error: "invalid", fields }, { status: 422 });

  const key = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_TO || company.email;
  const from = process.env.CONTACT_FROM;
  if (!key || !to || !from) return Response.json({ error: "not_configured" }, { status: 503 });

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [to],
      reply_to: data.email,
      subject: `Anfrage über ${company.website} – ${data.name}${data.place ? ` (${data.place})` : ""}`,
      text: inquiryText(data),
    }),
  }).catch(() => null);

  if (!res?.ok) {
    console.error("[anfrage] delivery failed", res?.status, await res?.text().catch(() => ""));
    return Response.json({ error: "delivery_failed" }, { status: 502 });
  }
  return Response.json({ ok: true });
}
