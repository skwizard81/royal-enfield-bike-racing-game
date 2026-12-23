import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createTrack } from './track.js';
import { buildWorld } from './world.js';
import { createBike } from './bike.js';
import { MODELS } from './enfield.js';
import { LAPS, LEVELS, brakeWarning, createRacers, standings, stepRace } from './race.js';
import { createAudio } from './audio.js';
import { stepCombat } from './combat.js';
import { createEffects } from './fx.js';
import { clamp, damp } from './util.js';
import { MOBILE } from './device.js';
import { createTouch } from './touch.js';
import { offerFullScreen } from './fullscreen.js';

const $ = (id) => document.getElementById(id);
// Riding gear of the seven rivals and of the player, who is always the last racer.
const SUITS = [
  { suit: 0x0e1a12, accent: 0x35d07f },
  { suit: 0x1a1a1a, accent: 0xc9a85c },
  { suit: 0x101a3a, accent: 0x2f8bff },
  { suit: 0x222222, accent: 0xff6a10 },
  { suit: 0x1b1130, accent: 0xb48cff },
  { suit: 0x141418, accent: 0x00d8e6 },
  { suit: 0x26201c, accent: 0xe9e9ee },
  { suit: 0x17171d, accent: 0xe01b2c, name: 'SOMESH' },
];
const BIKES = Object.keys(MODELS);
let choice = BIKES.includes(localStorage.getItem('bike')) ? localStorage.getItem('bike') : 'scram';
/** Which model each racer rides: the player's pick last, the other seven for the rivals. */
let lineup = [];
const built = new Map();

document.body.classList.toggle('touch', MOBILE);
const touch = MOBILE ? createTouch() : null;

// Phones draw straight to the screen: no bloom, blur or moving shadows.
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), powerPreference: 'high-performance', antialias: MOBILE });
let quality = Math.min(devicePixelRatio, 1.5);
renderer.setPixelRatio(quality);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.72;
renderer.shadowMap.enabled = !MOBILE;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.2, 6000);
scene.fog = new THREE.FogExp2(0xa98575, 0.0013);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MOBILE ? 0 : 4 }));
composer.setPixelRatio(quality);
composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.2, 0.4, 3.4));
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, blur: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float blur; varying vec2 vUv;
    void main(){
      vec2 dir = vUv - vec2(0.5, 0.52);
      float edge = smoothstep(0.12, 0.7, length(dir));
      vec3 c = vec3(0.0);
      for (int i = 0; i < 8; i++) c += texture2D(tDiffuse, vUv - dir * blur * edge * float(i) / 8.0).rgb;
      c /= 8.0;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= mix(vec3(0.92, 0.99, 1.08), vec3(1.08, 1.0, 0.92), smoothstep(0.05, 0.8, l));
      c = max(mix(vec3(l), c, 1.1), 0.0);
      c *= 1.0 - 0.38 * smoothstep(0.35, 0.85, length(dir));
      gl_FragColor = vec4(c, 1.0);
    }`,
});
composer.addPass(grade);
composer.addPass(new OutputPass());

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

/** Finds the sun in the sky image so light and shadows agree with what is visible. */
function sunDirection(hdr) {
  const { data, width, height } = hdr.image;
  let best = 0;
  let bx = 0;
  let by = 0;
  for (let y = 0; y < height / 2; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const l = THREE.DataUtils.fromHalfFloat(data[i]) + THREE.DataUtils.fromHalfFloat(data[i + 1]);
      if (l > best) [best, bx, by] = [l, x, y];
    }
  }
  const phi = (bx / width - 0.5) * Math.PI * 2;
  const theta = (0.5 - by / height) * Math.PI;
  return new THREE.Vector3(Math.cos(theta) * Math.cos(phi), Math.sin(theta), Math.cos(theta) * Math.sin(phi));
}

const keys = {};
const audio = createAudio();
let state = 'loading';
let level = LEVELS[localStorage.getItem('level')] ? localStorage.getItem('level') : 'medium';
let shake = 0;
let hits = 0;
let resumeState;
let cameraMode = 0;
let clock = 0;
let countdown = 0;
let racers;
let bikes;
let track;
let world;
let sun;
let sunDir;
let effects;
let hurtFlash = 0;

async function load() {
  const manager = new THREE.LoadingManager();
  manager.onProgress = (_, done, total) => ($('status').textContent = `Loading ${Math.round((done / total) * 100)}%`);
  const textures = new THREE.TextureLoader(manager);
  const sky = await new HDRLoader(manager).loadAsync(`${import.meta.env.BASE_URL}assets/sky.hdr`);
  sunDir = sunDirection(sky);
  // The raw sun is thousands of times brighter than the sky and would bloom over the whole screen.
  // The directional light stands in for it.
  const max = THREE.DataUtils.toHalfFloat(3);
  const px = sky.image.data;
  for (let i = 0; i < px.length; i++) if (i % 4 !== 3 && px[i] > max) px[i] = max;
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = sky;
  scene.environment = sky;
  scene.environmentIntensity = 0.85;
  scene.backgroundIntensity = 0.75;

  // A real sunset sun sits on the horizon; raise the light so shadows stay readable.
  const lightDir = sunDir.clone().setY(0).normalize().multiplyScalar(Math.cos(0.3)).setY(Math.sin(0.3));
  sun = new THREE.DirectionalLight(0xff9d5c, 4.2);
  sun.userData.dir = lightDir;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 400 });
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  track = createTrack();
  world = buildWorld(scene, track, textures);
  manager.onProgress = () => {};
  mountRiders();
  effects = createEffects(scene);
  reset('menu');
  await renderer.compileAsync(scene, camera);
  $('status').innerHTML = MOBILE ? 'Hold the screen to speed up, lift to slow down, tilt to steer, THROW and KICK to fight' : 'Press <kbd>Enter</kbd> to race';
  $('go').hidden = !MOBILE;
  if (MOBILE) offerFullScreen();
}

/** Puts every racer on a bike. Each bike is built once and kept for the next time it is picked. */
function mountRiders() {
  lineup = [...BIKES.filter((key) => key !== choice), choice];
  for (const bike of bikes ?? []) scene.remove(bike.root);
  bikes = lineup.map((key, i) => {
    const slot = `${i}:${key}`;
    if (!built.has(slot)) built.set(slot, createBike(key, SUITS[i]));
    scene.add(built.get(slot).root);
    return built.get(slot);
  });
  $('bike-name').textContent = MODELS[choice].name;
}

function pickBike(step) {
  choice = BIKES[(BIKES.indexOf(choice) + step + BIKES.length) % BIKES.length];
  localStorage.setItem('bike', choice);
  mountRiders();
  reset('menu');
}

function setLevel(name) {
  level = name;
  localStorage.setItem('level', name);
  for (const b of $('levels').children) b.classList.toggle('on', b.dataset.level === name);
}

function reset(next) {
  setLevel(level);
  racers = createRacers(level);
  shake = hits = 0;
  $('warn').hidden = $('draft').hidden = $('downed').hidden = true;
  hurtFlash = 0;
  $('hurt').style.opacity = 0;
  clock = 0;
  countdown = 3.999;
  state = next;
  $('menu').hidden = next !== 'menu';
  $('hud').hidden = next === 'menu';
  $('result').hidden = true;
  $('pause').hidden = true;
  $('count').textContent = '';
  snapCamera = true;
}

addEventListener('keydown', (e) => {
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  keys[e.code] = true;
  if (!e.repeat) press(e.code);
});

/** Acts on a key, or on the on-screen button that stands for it. */
function press(code) {
  if (state === 'loading') return;
  audio.start();
  if (state === 'menu' && (code === 'ArrowLeft' || code === 'KeyA')) pickBike(-1);
  if (state === 'menu' && (code === 'ArrowRight' || code === 'KeyD')) pickBike(1);
  if (code === 'Enter' && (state === 'menu' || state === 'finished')) reset('countdown');
  const picked = { Digit1: 'easy', Digit2: 'medium', Digit3: 'hard' }[code];
  if (picked && state === 'menu') {
    setLevel(picked);
    reset('menu');
  }
  if (code === 'KeyQ' && (state === 'finished' || state === 'paused')) reset('menu');
  if (code === 'KeyR' && state !== 'menu') reset('countdown');
  if (code === 'KeyC') cameraMode = (cameraMode + 1) % 3;
  if (code === 'KeyM') audio.toggleMute();
  if (code === 'KeyP' || code === 'Escape') {
    if (state === 'paused') state = resumeState;
    else if (state === 'race' || state === 'countdown') [resumeState, state] = [state, 'paused'];
    $('pause').hidden = state !== 'paused';
    if (state === 'paused') audio.silence();
  }
}

for (const button of document.querySelectorAll('[data-press]')) {
  button.addEventListener('click', () => {
    button.blur();
    if (MOBILE && button.dataset.press === 'Enter') startTouchRace();
    press(button.dataset.press);
  });
}

/** Uses the tap to unlock the tilt sensor and, where the phone allows it, go full screen. Either way up. */
function startTouchRace() {
  touch.enableTilt();
  document.documentElement.requestFullscreen?.().catch(() => {});
}

// Switching apps pauses the race.
const pauseIfRacing = () => (state === 'race' || state === 'countdown') && press('KeyP');
if (MOBILE) {
  document.addEventListener('visibilitychange', () => document.hidden && pauseIfRacing());
}

$('levels').addEventListener('click', (e) => {
  const name = e.target.closest('button')?.dataset.level;
  if (!name || state !== 'menu') return;
  setLevel(name);
  reset('menu');
  e.target.closest('button').blur();
});
addEventListener('keyup', (e) => (keys[e.code] = false));
addEventListener('blur', () => Object.keys(keys).forEach((k) => (keys[k] = false)));

const readKeys = () => ({
  throttle: !!(keys.ArrowUp || keys.KeyW),
  brake: !!(keys.ArrowDown || keys.KeyS),
  steer: (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0),
  boost: !!keys.Space,
  fire: !!keys.KeyF,
  kick: !!keys.KeyG,
});

const chest = (r) => {
  const p = bikes[racers.indexOf(r)].root.position.clone();
  p.y += 1.15;
  return p;
};

/** Turns what happened in the fight into sound, flashes and messages. */
function fight(events) {
  const me = racers[7];
  for (const e of events) {
    if (e.type === 'throw') {
      const thrower = bikes[racers.indexOf(e.from)];
      thrower.act({ ...e.from, stand: e.from.lift }, 0);
      thrower.point(e.to ? chest(e.to) : null);
      const { from: who, to: target, hit, time } = e;
      effects.lob(() => thrower.hand(), () => {
        if (target) {
          const at = chest(target);
          // A miss passes just wide of the target.
          if (!hit) at.x += 1.6;
          return at;
        }
        // With nobody to aim at, it lands on the trail a little way ahead of the thrower.
        const at = track.at(who.s + 30, who.d).pos.clone();
        at.y += 0.3;
        return at;
      }, time);
      if (who === me || target === me) audio.beep(who === me ? 320 : 240, 0.07);
    } else if (e.type === 'kick' && e.hit) {
      effects.spark(chest(e.from));
      if (e.from === me) audio.beep(95, 0.15);
    } else if (e.type === 'hurt' && e.who === me) {
      hurtFlash = 0.6;
      shake = 0.2;
      audio.beep(70, 0.2);
    } else if (e.type === 'fall' && e.who === me) {
      shake = 0.45;
      audio.beep(55, 0.6);
    }
  }
}

function placeBikes(dt) {
  racers.forEach((r, i) => {
    const f = track.at(r.s, r.d);
    const bike = bikes[i];
    const ground = f.pos.y;
    const alt = Math.max(r.alt, ground);
    bike.root.position.copy(f.pos).setY(alt);
    // Nose follows the slope on the ground and the flight path in the air.
    const slope = (track.height(r.s + 0.8) - track.height(r.s - 0.8)) / 1.6;
    const flying = r.air > 0.08;
    r.pitch = damp(r.pitch ?? 0, flying ? Math.atan2(r.vy, Math.max(r.v, 14)) * 0.9 : Math.atan(slope), flying ? 6 : 14, dt);
    bike.root.rotation.set(-r.pitch, Math.atan2(f.tan.x, f.tan.z) - Math.atan2(r.vd, Math.max(r.v, 18)), 0, 'YXZ');
    // The rider stands up for jumps, climbs and rough ground, and crouches to soak up a landing.
    r.soak = Math.max(0, (r.soak ?? 0) - dt * 2.5);
    if (r.thud) r.soak = 1;
    const rough = r.v > 8 ? 0.22 + 0.16 * Math.abs(Math.sin(r.s * 0.9) * Math.sin(r.s * 0.23)) : 0;
    const want = flying ? 1 : Math.abs(slope) > 0.035 ? 0.75 : rough;
    r.stand = damp(r.stand ?? 0, want, 7, dt);
    r.lift = r.stand - r.soak * 0.45;
    r.tuck = damp(r.tuck ?? 0, flying || slope < -0.02 ? -0.8 : 1, 5, dt);
    // Wheels kick up dirt behind the bikes near the player.
    if (!flying && r.v > 9 && Math.abs(r.s - racers[7].s) < 70 && Math.random() < dt * (MOBILE ? 12 : 30)) {
      effects.dust(bike.root.position.clone().addScaledVector(f.tan, -1.1).setY(alt + 0.2), 0.5 + r.v / 70);
    }
    bike.update(dt, r.v, r.roll, -r.steer * 0.12);
    bike.act({ ...r, stand: r.lift }, dt);
    // The shadow stays on the ground while the bike is in the air.
    bike.shadow.position.y = ground - alt + 0.05;
    // The barrel stays on the target while the arm is out.
    if (r.aiming > 0) bike.point(r.aimAt ? chest(r.aimAt) : null);
    // Blinks while it cannot be hit, just after getting up.
    bike.root.visible = !(r.safe > 0 && Math.floor(r.safe * 10) % 2);
    bike.flame.visible = r.boosting;
    bike.flame.scale.y = 0.8 + Math.random() * 0.4;
  });
}

const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
let snapCamera = true;
let orbit = 0;

function moveCamera(dt) {
  const me = racers[7];
  const f = track.at(me.s, me.d);
  const speed = me.v / 92;
  if (state === 'menu') {
    orbit += dt * 0.18;
    // Phones stand further back, leaving room for the title above and the buttons below.
    const away = MOBILE ? 4.3 : 3.4;
    camera.position.set(f.pos.x + Math.sin(orbit) * away, f.pos.y + 1.35, f.pos.z + Math.cos(orbit) * away);
    camera.lookAt(f.pos.x, f.pos.y + (MOBILE ? 0.55 : 0.75), f.pos.z);
    camera.fov = 45;
  } else {
    const [back, height, ahead] = [[4.4, 1.85, 7], [7.5, 3.0, 9], [-0.15, 1.52, 14]][cameraMode];
    const alt = Math.max(me.alt, f.pos.y);
    const want = f.pos.clone().addScaledVector(f.tan, -back).setY(height + (cameraMode === 2 ? alt : Math.max(alt * 0.7 + f.pos.y * 0.3, track.height(me.s - back) - 0.4)));
    // Looks part way toward the ground ahead, so crests and dips stay in view.
    const look = f.pos.clone().addScaledVector(f.tan, ahead).setY((cameraMode === 2 ? 1.1 : 0.9) + (alt + track.height(me.s + ahead)) / 2);
    if (cameraMode === 2) want.addScaledVector(f.right, Math.sin(me.roll) * 1.4);
    if (snapCamera || cameraMode === 2) {
      camPos.copy(want);
      camLook.copy(look);
      snapCamera = false;
    } else {
      // Smooth the offset, not the world position, so the camera never falls behind at speed.
      const move = f.tan.clone().multiplyScalar(me.v * dt);
      camPos.add(move).lerp(want, 1 - Math.exp(-9 * dt));
      camLook.add(move).lerp(look, 1 - Math.exp(-12 * dt));
    }
    camera.position.copy(camPos);
    // Never dips into the face of a jump the bike has just flown off.
    if (cameraMode !== 2) {
      const floor = Math.max(...[-3, -1.5, 0, 1.5, 3].map((x) => track.height(me.s - back + x)));
      camera.position.y = Math.max(camera.position.y, floor + 1.4);
    }
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
    camera.lookAt(camLook);
    camera.rotateZ(me.roll * (cameraMode === 2 ? 0.35 : 0.16));
    camera.fov = damp(camera.fov, 60 + speed * 22 + (me.boosting ? 8 : 0), 5, dt);
  }
  // The rider would block the helmet view.
  bikes[7].rider.visible = !(cameraMode === 2 && state !== 'menu');
  // An upright screen is narrow, so zoom out to keep the riders alongside in view.
  camera.zoom = camera.aspect < 1 ? 0.72 : 1;
  // On the start screen the whole length of the bike has to fit across an upright phone.
  if (state === 'menu') camera.zoom = Math.min(1, camera.aspect * 1.35);
  camera.updateProjectionMatrix();
  grade.uniforms.blur.value = state === 'race' ? Math.max(0, speed - 0.45) * 0.07 + (me.boosting ? 0.035 : 0) : 0;
  sun.target.position.copy(f.pos);
  sun.position.copy(f.pos).addScaledVector(sun.userData.dir, 180);
}

const map = $('map').getContext('2d');
function drawMap() {
  const xz = (p) => [110 + (-p.x - 205) * 0.17, 110 - (p.z - 10) * 0.17];
  map.clearRect(0, 0, 220, 220);
  map.beginPath();
  track.pts.forEach((p, i) => (i ? map.lineTo(...xz(p)) : map.moveTo(...xz(p))));
  map.closePath();
  map.strokeStyle = '#ffffffcc';
  map.lineWidth = 4;
  map.stroke();
  racers.forEach((r, i) => {
    map.beginPath();
    map.arc(...xz(track.at(r.s, r.d).pos), r.isPlayer ? 6 : 4, 0, 7);
    map.fillStyle = r.isPlayer ? '#ff3b4e' : `#${SUITS[i].accent.toString(16).padStart(6, '0')}`;
    map.fill();
  });
}

const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

function hud() {
  const me = racers[7];
  const order = standings(racers);
  const kmh = Math.round(me.v * 3.6);
  const bands = [0, 60, 105, 150, 195, 245, 345];
  const gear = Math.max(1, bands.findIndex((b) => kmh < b));
  const rpm = clamp((kmh - bands[gear - 1] * 0.7) / (bands[gear] - bands[gear - 1] * 0.7), 0.08, 1);
  $('pos').textContent = order.indexOf(me) + 1;
  $('lap').textContent = clamp(Math.floor(me.s / track.length) + 1, 1, LAPS);
  $('time').textContent = fmt(clock);
  $('speed').textContent = kmh;
  $('gear').textContent = kmh < 2 ? 'N' : `GEAR ${gear}`;
  $('rpm').style.width = `${rpm * 100}%`;
  $('nitro').style.width = `${me.nitro * 100}%`;
  const bend = state === 'race' ? brakeWarning(track, me.s, me.v) : 0;
  $('warn').hidden = !bend;
  $('warn').textContent = bend < 0 ? '◀ BRAKE' : 'BRAKE ▶';
  $('draft').hidden = !(state === 'race' && me.drafting);
  $('health').style.width = `${me.health}%`;
  $('downed').hidden = !(state === 'race' && me.down > 0);
  $('hurt').style.opacity = hurtFlash;
  drawMap();
  return rpm;
}

function finish() {
  state = 'finished';
  const order = standings(racers);
  const place = order.indexOf(racers[7]) + 1;
  $('headline').textContent = place === 1 ? 'You win!' : `You finished P${place}`;
  $('table').innerHTML = order
    .map((r) => `<li class="${r.isPlayer ? 'me' : ''}">${r.name} · ${MODELS[lineup[racers.indexOf(r)]].name}<span>${r.finish ? fmt(r.finish) : 'racing'}</span></li>`)
    .join('');
  $('result').hidden = false;
}

let last = performance.now();
let elapsed = 0;
let frames = 0;
let sampled = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  last = now;
  if (state === 'loading') return;
  const dt = Math.min(raw, 0.05);

  if (state !== 'paused') {
    const input = touch ? touch.read(dt) : readKeys();
    elapsed += dt;
    if (state === 'countdown') {
      const before = Math.floor(countdown);
      countdown -= dt;
      const n = Math.floor(countdown);
      if (n !== before) audio.beep(n ? 440 : 880, n ? 0.18 : 0.5);
      $('count').textContent = n > 0 ? n : 'GO';
      if (countdown < 1) state = 'race';
    } else if (state === 'race' || state === 'finished') {
      if (state === 'race') clock += dt;
      else racers.forEach((r) => !r.finish && r.s >= LAPS * track.length && (r.finish = clock));
      countdown -= dt;
      if (countdown < 0.2) $('count').textContent = '';
      stepRace(racers, track, input, clock, dt);
      fight(stepCombat(racers, input, level, dt));
      shake = damp(shake, 0, 6, dt);
      if (racers[7].thud) {
        shake = Math.max(shake, Math.min(0.3, racers[7].thud * 0.25));
        audio.beep(60, 0.2);
      }
      if (racers[7].hits > hits) {
        hits = racers[7].hits;
        shake = 0.35;
        audio.beep(70, 0.35);
      }
      if (state === 'race' && racers[7].finish) finish();
    }
    hurtFlash = Math.max(0, hurtFlash - dt * 1.5);
    effects.update(dt);
    placeBikes(dt);
    moveCamera(dt);
    world.update(elapsed);
    const rpm = hud();
    if (state === 'race' || state === 'countdown') {
      audio.update(state === 'race' ? rpm : input.throttle ? 0.6 : 0.1, racers[7].v, input.throttle, racers[7].boosting);
    } else audio.silence();
  }
  renderer.info.reset();
  if (MOBILE) renderer.render(scene, camera);
  else composer.render();

  // Lower the resolution if the device cannot hold a smooth frame rate.
  // A one-off stall, such as loading or switching tabs, says nothing about frame rate.
  if (raw > 0.25) return;
  frames++;
  sampled += raw;
  if (sampled > 3) {
    if (frames / sampled < 48 && quality > (MOBILE ? 0.8 : 0.9) && !document.hidden) {
      quality -= 0.2;
      renderer.setPixelRatio(quality);
      composer.setPixelRatio(quality);
    }
    window.__fps = Math.round(frames / sampled);
    frames = sampled = 0;
  }
}

window.__game = { get state() { return state; }, get racers() { return racers; }, renderer, scene, camera };
requestAnimationFrame(frame);
load().catch((err) => {
  console.error(err);
  $('status').textContent = `Could not load the game: ${err.message}`;
});
