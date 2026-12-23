import { armRacers, slide } from './combat.js';
import { HALF_WIDTH } from './track.js';
import { GRAVITY } from './course.js';
import { clamp, damp, rand } from './util.js';

export const LAPS = 3;
const EDGE = HALF_WIDTH - 0.7;
/**
 * Corner handling for the player. `grip` is the sideways acceleration the tyres hold. Beyond it the
 * bike runs wide (`wide`) and loses a little speed (`scrub`). A barrier hit keeps `keep` of the speed
 * and cuts the throttle for `stun` seconds, so braking for a sharp bend is faster than crashing.
 */
export const TUNE = { grip: 40, wide: 0.6, scrub: 0.1, keep: 0.45, stun: 1 };

// Rival top speed (m/s), cornering grip, acceleration, and how far ahead of the player they push at the end.
export const LEVELS = {
  easy: { top: 55, grip: 62, accel: 13, finale: -26 },
  medium: { top: 59, grip: 62, accel: 17, finale: -12 },
  hard: { top: 64, grip: 66, accel: 20, finale: 2 },
};

/** Direction (-1 left, 1 right) of a bend that needs braking now, or 0. */
export function brakeWarning(track, s, v) {
  // The road is wide enough to carry somewhat more speed than the tyres strictly hold.
  const grip = TUNE.grip * 1.6;
  for (let ahead = 0; ahead <= 130; ahead += 8) {
    const k = track.at(s + ahead).curv;
    if (k && v > Math.sqrt(grip / Math.abs(k) + 56 * ahead) + 2) return Math.sign(k);
  }
  return 0;
}

/** Fastest speed for the sharpest bend ahead, allowing for braking distance. */
export function cornerSpeed(track, s, grip, brakePower, look = 130) {
  let best = Infinity;
  for (let ahead = 0; ahead <= look; ahead += 8) {
    const k = Math.abs(track.at(s + ahead).curv);
    if (k > 1e-4) best = Math.min(best, Math.sqrt(grip / k + 2 * brakePower * ahead));
  }
  return best;
}

const NAMES = ['Vega', 'Marlowe', 'Kai', 'Duarte', 'Nyx', 'Santos', 'Rook'];

/** Racer state lives in track coordinates: `s` meters along the loop, `d` meters right of center. */
export function createRacers(level = 'medium') {
  const lv = LEVELS[level];
  const racers = [];
  for (let i = 0; i < 8; i++) {
    const isPlayer = i === 7;
    racers.push({
      name: isPlayer ? 'You' : NAMES[i],
      isPlayer,
      s: -8 - Math.floor(i / 2) * 6 - (i % 2) * 2.5,
      d: i % 2 ? 2.6 : -2.6,
      v: 0, vd: 0, roll: 0, steer: 0, nitro: 0.6, boosting: false, finish: 0,
      drafting: false, scraping: false, hits: 0, stun: 0,
      top: lv.top + rand(0, 6) - i * 0.3,
      grip: lv.grip + rand(-3, 3),
      accel: lv.accel + rand(0, 2),
      // Meters ahead of the player this rival likes to ride, and how that shifts on the last lap.
      spot: [38, -14, 26, -28, 14, -6, 52][i] ?? 0,
      finale: lv.finale,
      line: rand(-2, 2),
      alt: 0, vy: 0, ground: 0, air: 0, thud: 0, hit: 0,
    });
  }
  armRacers(racers);
  return racers;
}

function drivePlayer(r, track, racers, input, dt) {
  const bend = track.at(r.s).curv;
  // Sitting in a rival's slipstream cuts drag and refills nitro.
  r.drafting = r.v > 30 && racers.some((o) => o !== r && o.s - r.s > 3 && o.s - r.s < 24 && Math.abs(o.d - r.d) < 1.3);
  r.boosting = input.boost && r.nitro > 0.01 && input.throttle;
  r.nitro = clamp(r.nitro + (r.boosting ? -0.35 : r.drafting ? 0.16 : 0.035) * dt, 0, 1);
  const top = (r.boosting ? 72 : 58) + (r.drafting ? 4 : 0);
  r.stun = Math.max(0, r.stun - dt);
  const throttle = input.throttle && !r.stun;
  let a = throttle ? 15 * (1 - r.v / top) + 2 : -6;
  if (r.boosting) a += 8;
  if (r.drafting && throttle) a += 2.5;
  if (input.brake) a = -38;
  const excess = Math.max(0, Math.abs(bend) * r.v * r.v - TUNE.grip);
  a -= excess * TUNE.scrub;
  if (Math.abs(r.d) > HALF_WIDTH - 0.4 && r.v > 30) a -= 14;
  r.v = clamp(r.v + a * dt, 0, 75);
  if (throttle && r.v > top) r.v = damp(r.v, top, 2, dt);

  r.steer = damp(r.steer, input.steer, 8, dt);
  // Steering fights the outward push of a bend; past the grip limit the bike slides wide.
  // Tyres in the air can barely change direction.
  r.vd = r.steer * Math.min(r.v * 0.35, 13) * (r.air > 0.15 ? 0.4 : 1) - bend * r.v * r.v * 0.13 - Math.sign(bend) * excess * TUNE.wide;
}

/**
 * How fast a rival wants to go: the player's speed, corrected toward its own place in the pack.
 * Rivals surge and drop back around that place. Over the last lap the pack moves to where the
 * difficulty wants it, which decides how hard winning is.
 */
function packSpeed(r, track, player) {
  if (player.finish) return r.top;
  const last = clamp((player.s / track.length - (LAPS - 1)) / 0.7, 0, 1);
  const early = r.spot + 14 * Math.sin(player.s / 170 + r.spot);
  const spot = early + (r.spot * 0.2 + r.finale - early) * last;
  const gap = player.s + spot - r.s;
  // Behind their place they may go faster than the player, but less so at the end, so nitro can win.
  return clamp(player.v + gap * 0.5, 16, gap > 0 ? 76 + (r.top - 76) * last : r.top);
}

function driveRival(r, track, racers, player, dt) {
  const target = Math.min(packSpeed(r, track, player), cornerSpeed(track, r.s, r.grip, 22));
  const a = target > r.v ? (r.accel + 8) * (1 - r.v / 110) : -30;
  r.v = Math.max(0, r.v + a * dt);

  let want = r.line + clamp(track.at(r.s + 40).curv * 260, -3.5, 3.5);
  for (const o of racers) {
    const gap = o.s - r.s;
    if (o !== r && gap > 0 && gap < 14 && Math.abs(o.d - want) < 1.8) want = o.d + (o.d > 0 ? -2.4 : 2.4);
  }
  // Go round rocks and mud in the way.
  for (const o of track.obstacles) {
    if (o.type !== 'rock' && o.type !== 'mud') continue;
    const gap = track.ahead(o, r.s);
    const room = o.w / 2 + 0.8;
    if (gap > 0 && gap < 55 && Math.abs(o.d - want) < room) {
      const side = want >= o.d ? 1 : -1;
      want = Math.abs(o.d + side * room) < EDGE ? o.d + side * room : o.d - side * room;
    }
  }
  const vd = clamp((clamp(want, -EDGE + 0.5, EDGE - 0.5) - r.d) * 1.6, -5, 5);
  r.vd = damp(r.vd, vd, 4, dt);
  r.steer = clamp(r.vd / 10, -1, 1);
}

function collide(racers) {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      const ds = a.s - b.s;
      const dd = a.d - b.d;
      if (Math.abs(ds) > 2.1 || Math.abs(dd) > 0.85) continue;
      const push = (0.85 - Math.abs(dd)) * 0.5 * (dd >= 0 ? 1 : -1);
      a.d += push;
      b.d -= push;
      const [front, back] = ds > 0 ? [a, b] : [b, a];
      if (back.v > front.v) {
        const mid = (back.v + front.v) / 2;
        back.v = mid - 1;
        front.v = mid + 1;
      }
    }
  }
}

/** Gravity: a bike leaves the ground when the trail drops away faster than it can fall. */
function hop(r, track, dt) {
  const ground = track.height(r.s);
  r.thud = 0;
  r.vy -= GRAVITY * dt;
  r.alt += r.vy * dt;
  if (r.alt <= ground) {
    if (r.air > 0.25) r.thud = r.air;
    r.alt = ground;
    r.vy = (ground - r.ground) / dt;
    r.air = 0;
  } else r.air += dt;
  r.ground = ground;
}

/** Rocks and mud slow whoever rides through them, and tyres bounce them. Jumping over avoids it. */
function obstruct(r, track, dt) {
  if (r.alt - r.ground > 0.5) return;
  for (const o of track.obstacles) {
    if (o.type !== 'rock' && o.type !== 'mud' && o.type !== 'tyres') continue;
    const gap = track.ahead(o, r.s);
    if (gap > 0.6 || gap < -o.len || Math.abs(r.d - o.d) > o.w / 2 + 0.25) continue;
    if (o.type === 'mud') r.v = damp(r.v, Math.min(r.v, 26), 2.5, dt);
    else if (o.type === 'tyres') {
      // A rubber bounce that costs no speed.
      if (r.hit !== o.id) {
        r.hit = o.id;
        r.vy = 6.5;
        r.alt = r.ground + 0.05;
      }
    } else if (r.hit !== o.id) {
      r.hit = o.id;
      r.v *= 0.45;
      if (r.isPlayer) {
        r.stun = 0.6;
        r.hits++;
      }
    }
  }
}

export function stepRace(racers, track, input, time, dt) {
  const player = racers.find((r) => r.isPlayer);
  for (const r of racers) {
    if (r.down > 0) slide(r, dt);
    else if (r.isPlayer && !r.finish) drivePlayer(r, track, racers, input, dt);
    else driveRival(r, track, racers, player, dt);
    r.s += r.v * dt;
    r.d += r.vd * dt;
    hop(r, track, dt);
    if (!(r.down > 0)) obstruct(r, track, dt);
    const atWall = Math.abs(r.d) > HALF_WIDTH + 0.6;
    if (atWall && r.isPlayer && !r.scraping) {
      r.v *= TUNE.keep;
      r.stun = TUNE.stun;
      r.hits++;
    }
    r.scraping = atWall;
    if (atWall) {
      r.d = Math.sign(r.d) * (HALF_WIDTH + 0.6);
      r.v = damp(r.v, Math.min(r.v, 26), 3, dt);
    }
    const bend = track.at(r.s).curv;
    if (r.down <= 0) r.roll = damp(r.roll, clamp(Math.atan((bend * r.v * r.v) / 40) + r.steer * 0.3, -0.85, 0.85), 7, dt);
    if (!r.finish && r.s >= LAPS * track.length) r.finish = time;
  }
  collide(racers);
}

export function standings(racers) {
  return [...racers].sort((a, b) => (a.finish || 1e9) - (b.finish || 1e9) || b.s - a.s);
}
