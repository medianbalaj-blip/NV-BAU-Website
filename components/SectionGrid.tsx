/**
 * Structural column grid behind a section: hairlines that draw in on entry,
 * drift with scroll and carry a travelling light pulse. Animated by Motion.tsx via [data-sgrid].
 */
export default function SectionGrid({ cols = 6, tone = "dark" }: { cols?: number; tone?: "dark" | "light" }) {
  return (
    <div className={`sgrid sgrid--${tone}`} data-sgrid aria-hidden="true">
      {Array.from({ length: cols }).map((_, i) => (
        <span key={i} className="sgrid__line">
          <span className="sgrid__pulse" style={{ animationDelay: `${(i * 1.7) % 6}s` }} />
        </span>
      ))}
    </div>
  );
}
