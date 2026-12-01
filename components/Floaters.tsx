/**
 * Architectural drafting marks that float through a section at different depths
 * (crosses, survey squares, level markers, dimension ticks). Positions are fixed
 * (no randomness on the server → no hydration mismatch). Animated by Motion.tsx via
 * [data-float] (speed = parallax depth, rot = scroll rotation).
 */
type Mark = { k: "cross" | "square" | "level" | "tick" | "dot"; x: number; y: number; s: number; speed: number; rot: number };

const SETS: Record<string, Mark[]> = {
  a: [
    { k: "cross", x: 8, y: 12, s: 22, speed: -40, rot: 90 },
    { k: "square", x: 88, y: 18, s: 26, speed: 30, rot: -45 },
    { k: "level", x: 72, y: 64, s: 34, speed: -20, rot: 0 },
    { k: "tick", x: 18, y: 78, s: 40, speed: 55, rot: 30 },
    { k: "dot", x: 52, y: 40, s: 6, speed: -70, rot: 0 },
    { k: "cross", x: 94, y: 86, s: 14, speed: 25, rot: -90 },
  ],
  b: [
    { k: "square", x: 6, y: 30, s: 18, speed: 45, rot: 45 },
    { k: "cross", x: 46, y: 8, s: 18, speed: -30, rot: 180 },
    { k: "tick", x: 82, y: 46, s: 46, speed: -55, rot: -20 },
    { k: "dot", x: 30, y: 70, s: 7, speed: 60, rot: 0 },
    { k: "level", x: 92, y: 80, s: 30, speed: 20, rot: 0 },
  ],
};

export default function Floaters({ set = "a", tone = "light" }: { set?: "a" | "b"; tone?: "light" | "dark" }) {
  return (
    <div className={`floaters floaters--${tone}`} aria-hidden="true">
      {SETS[set].map((m, i) => (
        <span
          key={i}
          className={`floater floater--${m.k}`}
          data-float={m.speed}
          data-rot={m.rot}
          style={{ left: `${m.x}%`, top: `${m.y}%`, width: m.s, height: m.k === "level" ? m.s / 2 : m.k === "tick" ? 1 : m.s }}
        />
      ))}
    </div>
  );
}
