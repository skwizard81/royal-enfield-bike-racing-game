// The dirt course: hills, jump ramps and the obstacles lying on the trail.

export const GRAVITY = 22; // Stronger than real, so jumps feel snappy.
const RAMP = { rise: 12, drop: 1.5, height: 1.5 };
// A low crest that lifts the bike off briefly, and a hollow it drops into.
const CREST = { rise: 9, drop: 2, height: 0.7 };
const DIP = { len: 34, depth: 1.5 };

export function createCourse(length, curvature) {
  let seed = 41;
  const random = (a = 0, b = 1) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);
  const wrap = (s) => ((s % length) + length) % length;

  /** True where the trail stays nearly straight, so a jump does not throw riders off the bend. */
  const straight = (s, span) => {
    for (let k = -10; k <= span; k += 10) if (Math.abs(curvature(wrap(s + k))) > 0.008) return false;
    return true;
  };

  const obstacles = [];
  const kinds = ['ramp', 'tyres', 'dip', 'crest', 'rock', 'crest', 'mud', 'tyres'];
  let turn = 0;
  // The first and last stretches stay clear for the start grid.
  for (let s = 170; s < length - 90; s += random(45, 75)) {
    let type = kinds[turn++ % kinds.length];
    if (type === 'ramp' && !straight(s, 50)) type = 'rock';
    if (type === 'ramp') obstacles.push({ type, s, d: 0, w: 14, len: RAMP.rise + RAMP.drop });
    else if (type === 'crest') obstacles.push({ type, s, d: 0, w: 14, len: CREST.rise + CREST.drop });
    else if (type === 'dip') obstacles.push({ type, s, d: 0, w: 14, len: DIP.len });
    else if (type === 'tyres') obstacles.push({ type, s, d: random(-3, 3), w: 6, len: 1 });
    else if (type === 'rock') obstacles.push({ type, s, d: random(-4.5, 4.5), w: 2, len: 1.6 });
    else obstacles.push({ type, s, d: random(-3, 3), w: 6, len: 14 });
  }
  obstacles.forEach((o, i) => (o.id = i + 1));
  const shapes = obstacles.filter((o) => o.type === 'ramp' || o.type === 'crest' || o.type === 'dip');

  /** Trail height in meters at distance `s`. It does not change across the width of the trail. */
  function height(s) {
    const at = wrap(s);
    const turns = (cycles, phase) => Math.sin((at / length) * cycles * Math.PI * 2 + phase);
    const fromStart = Math.min(at, length - at);
    const t = Math.min(1, Math.max(0, (fromStart - 40) / 120));
    let y = (2.8 * turns(9, 0) + 1.1 * turns(23, 1.7)) * t * t * (3 - 2 * t);
    for (const o of shapes) {
      const x = at - o.s;
      if (x <= 0 || x >= o.len) continue;
      if (o.type === 'dip') y -= DIP.depth * Math.sin((x / DIP.len) * Math.PI) ** 2;
      else {
        const { rise, drop, height: top } = o.type === 'ramp' ? RAMP : CREST;
        y += x < rise ? top * (x / rise) ** 1.3 : top * (1 - (x - rise) / drop);
      }
    }
    return y;
  }

  /** Meters along the trail from `s` to the obstacle, negative once passed. */
  const ahead = (o, s) => {
    const gap = wrap(o.s - s);
    return gap > length / 2 ? gap - length : gap;
  };

  return { obstacles, height, ahead };
}
