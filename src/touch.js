import { clamp } from './util.js';

const FULL_LOCK = 24; // Degrees of tilt for full steering.
const DEAD_ZONE = 2.5;
const DRAG = 70; // Pixels of finger travel for full steering when there is no tilt sensor.
const BRAKE_AFTER = 0.6; // Seconds the bike coasts after the finger lifts, before it brakes.

/** Touch and tilt controls: hold the screen to accelerate, lift to slow down, tilt to steer. */
export function createTouch() {
  const fingers = new Map();
  let tilt = 0;
  let tilted = false;
  let released = 0;

  const onTilt = (e) => {
    if (e.beta === null || e.gamma === null) return;
    tilted = true;
    const beta = (e.beta * Math.PI) / 180;
    const gamma = (e.gamma * Math.PI) / 180;
    // Which way is up, seen in the phone's own axes, then turned to match how the screen is held.
    const x = -Math.cos(beta) * Math.sin(gamma);
    const y = Math.sin(beta);
    const turn = ((screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI) / 180;
    const right = x * Math.cos(turn) - y * Math.sin(turn);
    const up = x * Math.sin(turn) + y * Math.cos(turn);
    // Turning the phone like a steering wheel moves "up" the opposite way on the screen.
    const degrees = (-Math.atan2(right, up) * 180) / Math.PI;
    tilt = clamp((Math.sign(degrees) * Math.max(0, Math.abs(degrees) - DEAD_ZONE)) / (FULL_LOCK - DEAD_ZONE), -1, 1);
  };

  addEventListener('pointerdown', (e) => {
    if (e.target.closest('button:not(#boost, #fire, #kick)')) return;
    fingers.set(e.pointerId, { start: e.clientX, x: e.clientX, button: e.target.closest('#boost, #fire, #kick')?.id });
  });
  addEventListener('pointermove', (e) => {
    const finger = fingers.get(e.pointerId);
    if (finger) finger.x = e.clientX;
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => fingers.delete(e.pointerId));
  addEventListener('blur', () => fingers.clear());
  addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    /** iPhones only share the tilt sensor after a tap asks for it, so call this from a button. */
    async enableTilt() {
      try {
        if (typeof DeviceOrientationEvent?.requestPermission === 'function' && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return;
        addEventListener('deviceorientation', onTilt);
      } catch {
        // Refused or unsupported: steering falls back to dragging the finger.
      }
    },
    get hasTilt() {
      return tilted;
    },
    read(dt) {
      const all = [...fingers.values()];
      const throttle = all.length > 0;
      released = throttle ? 0 : released + dt;
      const drive = all.find((f) => !f.button);
      const pressed = (id) => all.some((f) => f.button === id);
      return {
        throttle,
        brake: released > BRAKE_AFTER,
        boost: pressed('boost'),
        fire: pressed('fire'),
        kick: pressed('kick'),
        steer: tilted ? tilt : drive ? clamp((drive.x - drive.start) / DRAG, -1, 1) : 0,
      };
    },
  };
}
