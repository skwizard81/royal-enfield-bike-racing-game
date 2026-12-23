// Runs whole races without graphics to check the balance: `node tools/simulate.mjs`
import { createTrack, HALF_WIDTH } from '../src/track.js';
import { LAPS, createRacers, standings, stepRace } from '../src/race.js';

const track = createTrack();

// Stand-ins for three kinds of players.
const DRIVERS = {
  beginner: { react: 0.3, brake: false, boost: false, look: 20 },
  average: { react: 0.18, brake: true, boost: false, look: 110, grip: 66 },
  skilled: { react: 0.05, brake: true, boost: true, look: 130, grip: 70 },
};

function input(me, k, mem, dt) {
  mem.t -= dt;
  if (mem.t <= 0) {
    mem.t = k.react;
    const want = Math.max(-3.5, Math.min(3.5, track.at(me.s + 40).curv * 260));
    const push = track.at(me.s).curv * me.v * me.v * 0.13;
    const feed = push / Math.max(1, Math.min(me.v * 0.35, 13));
    let line = want;
    for (const o of track.obstacles) {
      const gap = track.ahead(o, me.s);
      if (k.look > 20 && (o.type === 'mud' || o.type === 'rock') && gap > 0 && gap < 60 && Math.abs(o.d - line) < o.w / 2 + 0.8) {
        line = o.d > 0 ? o.d - o.w / 2 - 1.2 : o.d + o.w / 2 + 1.2;
      }
    }
    mem.steer = Math.max(-1, Math.min(1, Math.round((line - me.d) * 0.4 + feed)));
    let brake = false;
    if (k.brake) {
      for (let a = 0; a <= k.look; a += 10) {
        const c = Math.abs(track.at(me.s + a).curv);
        if (c > 1e-4 && me.v > Math.sqrt(k.grip / c + 56 * a)) brake = true;
      }
    }
    mem.brake = brake;
  }
  const straight = Math.abs(track.at(me.s + 60).curv) < 0.004;
  return { throttle: !mem.brake, brake: mem.brake, steer: mem.steer, boost: k.boost && straight };
}

let max = 0;
for (let s = 0; s < track.length; s += 2) max = Math.max(max, Math.abs(track.at(s).curv));
console.log(`track ${Math.round(track.length)} m, tightest bend radius ${Math.round(1 / max)} m`);

for (const level of ['easy', 'medium', 'hard']) {
console.log(`\n${level}`);
for (const [name, k] of Object.entries(DRIVERS)) {
  const racers = createRacers(level);
  const me = racers[7];
  const mem = { t: 0, steer: 0 };
  const dt = 1 / 60;
  let t = 0;
  let wall = 0;
  let led;
  const lapPlace = [];
  while (t < 600 && !me.finish) {
    t += dt;
    stepRace(racers, track, input(me, k, mem, dt), t, dt);
    if (Math.abs(me.d) > HALF_WIDTH - 0.4) wall += dt;
    const place = standings(racers).indexOf(me) + 1;
    if (place === 1 && led === undefined) led = t;
    if (me.s > (lapPlace.length + 1) * track.length) lapPlace.push(place);
  }
  const order = standings(racers);
  const lead = Math.max(...racers.filter((r) => r !== me).map((r) => r.s));
  console.log(
    `${name.padEnd(9)} finished P${order.indexOf(me) + 1} in ${t.toFixed(1)}s | place per lap ${lapPlace} | ` +
      `first led at ${led ? led.toFixed(0) + 's' : 'never'} | crashes ${me.hits} | gap to best rival ${Math.round(me.s - lead)} m`,
  );
}
}
