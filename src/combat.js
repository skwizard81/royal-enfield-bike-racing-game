import { clamp, damp } from './util.js';

export const DOWN_TIME = 2.6;
const SAFE_TIME = 2.5;
const RANGE = 45;
const AIM = 1.5; // How far off the shooter's line (meters) a target can be and still be hit.

// How often rivals shoot and how good they are, by difficulty.
const RIVALS = {
  easy: { wait: 3.4, hit: 0.3, damage: 14 },
  medium: { wait: 2.6, hit: 0.4, damage: 18 },
  hard: { wait: 1.9, hit: 0.5, damage: 22 },
};

export function armRacers(racers) {
  racers.forEach((r, i) => Object.assign(r, { health: 100, down: 0, safe: 0, gunWait: 3 + i * 0.4, kickWait: 2, kicking: 0, kickSide: 1, firing: 0, aiming: 0, aimAt: null }));
}

const canFight = (r) => r.down <= 0 && !r.finish;
const canBeHit = (r) => canFight(r) && r.safe <= 0;

function hurt(target, damage, events) {
  target.health -= damage;
  events.push({ type: 'hurt', who: target });
  if (target.health <= 0) {
    target.health = 0;
    target.down = DOWN_TIME;
    target.fallSide = target.d >= 0 ? -1 : 1; // Falls toward the middle of the road, not into the wall.
    events.push({ type: 'fall', who: target });
  }
}

/** Nearest rider ahead and roughly in line. */
function aim(shooter, racers) {
  let best = null;
  for (const o of racers) {
    const gap = o.s - shooter.s;
    if (o === shooter || !canBeHit(o) || gap < 2 || gap > RANGE || Math.abs(o.d - shooter.d) > AIM + gap * 0.04) continue;
    if (!best || gap < best.s - shooter.s) best = o;
  }
  return best;
}

/** Nearest rider close enough alongside to kick. */
function alongside(r, racers) {
  return racers.find((o) => o !== r && canBeHit(o) && Math.abs(o.s - r.s) < 2.4 && Math.abs(o.d - r.d) < 2.2);
}

function shoot(r, target, hits, damage, events) {
  r.firing = 0.12;
  r.aiming = 0.8;
  r.aimAt = target;
  events.push({ type: 'shot', from: r, to: target, hit: !!target && hits });
  if (target && hits) hurt(target, damage, events);
}

function kick(r, target, side, damage, events) {
  r.kicking = 0.35;
  r.kickSide = side;
  events.push({ type: 'kick', from: r, hit: !!target });
  if (!target) return;
  target.d += side * 0.9;
  target.v *= 0.9;
  hurt(target, damage, events);
}

/** Advances every rider's gun, boot and health, and returns what happened for sound and effects. */
export function stepCombat(racers, input, level, dt) {
  const events = [];
  const rival = RIVALS[level];
  for (const r of racers) {
    r.gunWait -= dt;
    r.kickWait -= dt;
    r.kicking = Math.max(0, r.kicking - dt);
    r.firing = Math.max(0, r.firing - dt);
    r.aiming = Math.max(0, r.aiming - dt);
    r.safe = Math.max(0, r.safe - dt);
    if (r.down > 0) {
      r.down -= dt;
      if (r.down <= 0) Object.assign(r, { down: 0, health: 100, safe: SAFE_TIME });
      continue;
    }
    r.health = Math.min(100, r.health + 3 * dt);
    if (r.finish) continue;

    const near = alongside(r, racers);
    const side = near ? Math.sign(near.d - r.d) || 1 : r.d > 0 ? -1 : 1;
    if (r.isPlayer) {
      if (input.fire && r.gunWait <= 0) {
        r.gunWait = 0.45;
        shoot(r, aim(r, racers), true, 34, events);
      }
      if (input.kick && r.kickWait <= 0) {
        r.kickWait = 0.8;
        kick(r, near, side, 55, events);
      }
      continue;
    }
    if (near && r.kickWait <= 0) {
      r.kickWait = 2.5 + Math.random() * 2;
      kick(r, near, side, near.isPlayer ? rival.damage * 2 : 45, events);
    }
    if (r.gunWait <= 0) {
      const target = aim(r, racers);
      if (target) {
        r.gunWait = rival.wait * (0.7 + Math.random() * 0.8);
        shoot(r, target, Math.random() < rival.hit, target.isPlayer ? rival.damage : 26, events);
      }
    }
  }
  return events;
}

/** A downed bike slides to a stop where it fell. */
export function slide(r, dt) {
  r.v = damp(r.v, 0, 1.8, dt);
  r.vd = damp(r.vd, 0, 4, dt);
  r.steer = 0;
  r.boosting = r.drafting = false;
  r.roll = damp(r.roll, clamp((r.fallSide ?? 1) * 1.45, -1.45, 1.45), 9, dt);
}
