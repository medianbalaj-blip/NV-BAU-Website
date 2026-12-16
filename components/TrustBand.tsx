import { serviceArea, trust } from "@/content/site";

/**
 * Proof band directly after the hero: verified facts only (entries with `value: null`
 * in content/site.ts stay hidden until confirmed) plus the towns we work in.
 */
export default function TrustBand() {
  const facts = trust.filter((t): t is { label: string; value: string } => Boolean(t.value));

  return (
    <section className="trust" aria-label="Auf einen Blick">
      <div className="shell trust__inner">
        <dl className="trust__facts">
          {facts.map((f) => (
            <div key={f.label} className="trust__fact">
              <dt className="trust__label">{f.label}</dt>
              <dd className="trust__value">{f.value}</dd>
            </div>
          ))}
        </dl>
        <p className="trust__area">
          <span className="trust__label">Unterwegs in</span>{" "}
          {serviceArea.map((town, i) => (
            <span key={town}>
              {town}
              {i < serviceArea.length - 1 && <span aria-hidden="true"> · </span>}
            </span>
          ))}
          <span> und Umgebung</span>
        </p>
      </div>
    </section>
  );
}
