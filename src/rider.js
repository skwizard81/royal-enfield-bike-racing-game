import { MOBILE } from './device.js';
import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { createRifle } from './gunner.js';
import { blend, limb, oval, sculpt } from './sculpt.js';
import { GRIPS } from './enfield.js';
import { canvasTexture, rand } from './util.js';

const V = (p) => new THREE.Vector3(...p);
// Phones sculpt the riders at half the resolution, which loads faster and draws far fewer faces.
const COARSE = MOBILE ? 2.2 : 1;
const CELL = 0.006 * COARSE;

// Fine leather grain, so highlights break up like real hide.
const grain = canvasTexture(256, 256, (g) => {
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const c = Math.floor(rand(60, 200));
    g.fillStyle = `rgb(${c},${c},${c})`;
    g.fillRect(rand(0, 256), rand(0, 256), 2, 2);
  }
}, { repeat: true, srgb: false });

/** Elbow or knee position for two bones of fixed length, bending toward `pole`. */
function joint(root, end, l1, l2, pole) {
  const dir = V(end).sub(V(root));
  const d = Math.min(dir.length(), l1 + l2 - 0.001);
  dir.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const side = V(pole).addScaledVector(dir, -V(pole).dot(dir)).normalize();
  return V(root).addScaledVector(dir, a).addScaledVector(side, Math.sqrt(Math.max(l1 * l1 - a * a, 0))).toArray();
}

const mix = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);

// `back` straightens the torso from a full tuck (radians), around the hips.
const POSTURES = {
  sport: { back: 0.1, knee: [0.21, 0.765, 0.1], ankle: [0.2, 0.47, -0.2] },
  upright: { back: 0.36, knee: [0.22, 0.76, 0.13], ankle: [0.2, 0.46, -0.08] },
  cruiser: { back: 0.46, knee: [0.23, 0.76, 0.19], ankle: [0.21, 0.45, 0.22] },
};
const HIP_Y = 0.94;
const HIP_Z = -0.3;

/** Moves a point of the tucked torso to where it sits with the back raised by `back`. */
function raise([x, y, z], back) {
  const dy = y - HIP_Y;
  const dz = z - HIP_Z;
  return [x, HIP_Y + dy * Math.cos(back) + dz * Math.sin(back), HIP_Z + dz * Math.cos(back) - dy * Math.sin(back)];
}

/** Skeleton of a rider whose hands sit on the grips at `grip` (right side, bike faces +Z). */
function pose(grip, posture) {
  return [-1, 1].map((s) => {
    const shoulder = raise([s * 0.17, 1.235, 0.02], posture.back);
    const wrist = [s * (grip[0] - 0.02), grip[1] + 0.035, grip[2] - 0.055];
    const hip = [s * 0.095, 0.94, -0.3];
    const knee = [s * posture.knee[0], posture.knee[1], posture.knee[2]];
    const ankle = [s * posture.ankle[0], posture.ankle[1], posture.ankle[2]];
    return {
      s, shoulder, wrist, hip, knee, ankle,
      elbow: joint(shoulder, wrist, 0.27, 0.25, [s, -0.6, -0.2]),
      hand: [s * grip[0], grip[1] + 0.01, grip[2]],
    };
  });
}

function buildShapes(grip, posture) {
  const { back } = posture;
  const sides = pose(grip, posture);
  const up = (p) => raise(p, back);
  const suit = [
    oval([0, 0.95, -0.29], [0.14, 0.1, 0.13], 0.5),
    oval(up([0, 1.05, -0.17]), [0.125, 0.14, 0.095], 0.75 - back),
    oval(up([0, 1.17, -0.035]), [0.17, 0.15, 0.115], 0.85 - back),
    limb(up([0, 1.22, 0.05]), up([0, 1.31, 0.12]), 0.062, 0.052),
    // Aerodynamic back hump.
    oval(up([0, 1.265, -0.062]), [0.055, 0.036, 0.11], 0.74 - back),
  ];
  const gloves = [];
  const boots = [];
  for (const { s, shoulder, elbow, wrist, hand, hip, knee, ankle } of sides) {
    suit.push(
      limb(up([s * 0.07, 1.23, 0.02]), shoulder, 0.085, 0.072),
      limb(shoulder, mix(shoulder, elbow, 0.45), 0.07, 0.057),
      limb(mix(shoulder, elbow, 0.45), elbow, 0.057, 0.045),
      limb(elbow, mix(elbow, wrist, 0.3), 0.045, 0.048),
      limb(mix(elbow, wrist, 0.3), wrist, 0.048, 0.03),
      limb(hip, mix(hip, knee, 0.5), 0.092, 0.075),
      limb(mix(hip, knee, 0.5), knee, 0.075, 0.056),
      limb(knee, mix(knee, ankle, 0.35), 0.056, 0.062),
      limb(mix(knee, ankle, 0.35), ankle, 0.062, 0.041),
    );
    const knuckle = [hand[0] + s * 0.005, hand[1] + 0.022, hand[2] + 0.012];
    gloves.push(
      limb(mix(wrist, elbow, 0.22), wrist, 0.038, 0.032),
      limb(wrist, knuckle, 0.033, 0.03),
      limb([knuckle[0] - 0.036, knuckle[1], knuckle[2]], [knuckle[0] + 0.036, knuckle[1], knuckle[2]], 0.022, 0.02),
    );
    for (let f = -1.5; f <= 1.5; f++) {
      const x = knuckle[0] + f * 0.021;
      gloves.push(limb([x, knuckle[1], knuckle[2]], [x, hand[1] - 0.028, hand[2] + 0.026], 0.012, 0.01));
    }
    gloves.push(limb(wrist, [hand[0] - s * 0.04, hand[1] - 0.025, hand[2] - 0.005], 0.018, 0.012));
    const heel = [ankle[0], ankle[1] - 0.065, ankle[2] - 0.025];
    boots.push(
      limb(mix(ankle, knee, 0.35), ankle, 0.056, 0.049),
      limb(ankle, heel, 0.049, 0.045),
      limb(heel, [ankle[0], ankle[1] - 0.095, ankle[2] + 0.13], 0.046, 0.033),
    );
  }
  const folds = (x, y, z) => {
    let amp = 0;
    for (const { elbow, knee } of sides) {
      for (const [p, r] of [[elbow, 0.08], [knee, 0.09]]) {
        amp = Math.max(amp, 1 - Math.hypot(x - p[0], y - p[1], z - p[2]) / r);
      }
    }
    return amp * 0.0028 * Math.sin((y * 2 + z) * 150 + x * 40);
  };
  const body = blend(suit, 0.045);
  return {
    sides,
    suit: (x, y, z) => body(x, y, z) + folds(x, y, z),
    gloves: blend(gloves, 0.014),
    boots: blend(boots, 0.02),
  };
}

const helmetShell = blend([
  oval([0, 0.012, -0.012], [0.128, 0.128, 0.142]),
  oval([0, -0.052, 0.052], [0.098, 0.072, 0.108]),
  // Rear spoiler.
  oval([0, 0.035, -0.138], [0.07, 0.022, 0.05], -0.25),
], 0.03);

const cache = new Map();

/** Meshing takes a moment, so bikes of the same model share the geometry. */
function geometry(name) {
  const key = name;
  const grip = GRIPS[name];
  if (!cache.has(key)) {
    const posture = POSTURES[name];
    const shapes = buildShapes(grip, posture);
    cache.set(key, {
      sides: shapes.sides,
      back: posture.back,
      suit: sculpt(shapes.suit, [-0.48, 0.3, -0.52], [0.48, 1.6, 0.5], CELL),
      gloves: sculpt(shapes.gloves, [-0.48, grip[1] - 0.15, grip[2] - 0.3], [0.48, grip[1] + 0.2, grip[2] + 0.16], 0.005 * COARSE),
      boots: sculpt(shapes.boots, [-0.3, 0.28, -0.34], [0.3, 0.68, 0.44], CELL),
    });
  }
  return cache.get(key);
}

let helmetGeo;

/** Race-suit artwork: accent shoulders, side and limb stripes, dark stretch panels. */
function liverySuit(geo, sides, back, suitColor, accentColor) {
  const base = new THREE.Color(suitColor);
  const accent = new THREE.Color(accentColor);
  const white = new THREE.Color(0xd9d9dc);
  const dark = new THREE.Color(0x0b0b0d);
  const out = geo.clone();
  const p = out.attributes.position;
  const nrm = out.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  // Fades each panel over one mesh cell, so its edge is a clean line instead of stair steps.
  const paint = (color, inside) => c.lerp(color, THREE.MathUtils.smoothstep(inside, -CELL * 0.6, CELL * 0.6));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ax = Math.abs(x);
    // Where this point would be on a fully tucked rider, so the artwork follows the posture.
    const [, ty, tz] = y > HIP_Y ? raise([x, y, z], -back) : [x, y, z];
    // Normals measured in the same units as distances.
    const outward = (Math.abs(nrm.getX(i)) - 0.74) * 0.07;
    const side = sides[x < 0 ? 0 : 1];
    // Height along the spine, from the seat (0) to the neck (about 0.37).
    const up = (ty - 0.95) * 0.68 + (tz + 0.29) * 0.73;
    c.copy(base);
    paint(accent, Math.min(ax - 0.12, ty - 1.19, tz + 0.09));
    paint(accent, Math.min(ax - 0.17, outward, ty - 0.99));
    paint(white, Math.min(ax - 0.2, outward, ty - 1.08, 1.13 - ty));
    paint(accent, Math.min(outward, 0.93 - y, y - 0.52));
    paint(accent, Math.min(outward, up - 0.02, 0.27 - up, 0.2 - ax));
    paint(white, Math.min(0.022 - Math.abs(up - 0.25), 0.17 - ax, y - 1.0));
    paint(accent, Math.min(0.012 - Math.abs(up - 0.205), 0.165 - ax, y - 1.0));
    for (const [q, r] of [[side.knee, 0.05], [side.elbow, 0.04]]) {
      paint(dark, r - Math.hypot(x - q[0], y - q[1], z - q[2]));
    }
    c.toArray(colors, i * 3);
    uv[i * 2] = (x + z) * 9;
    uv[i * 2 + 1] = (y + z) * 9;
  }
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

/** Splits the helmet surface into paint, visor, trim and stripe materials. */
function helmetGeometry() {
  if (helmetGeo) return helmetGeo;
  const geo = sculpt(helmetShell, [-0.16, -0.16, -0.21], [0.16, 0.16, 0.18], 0.0045 * COARSE);
  const p = geo.attributes.position;
  const groups = [[], [], [], []];
  const index = geo.index.array;
  for (let i = 0; i < index.length; i += 3) {
    let x = 0;
    let y = 0;
    let z = 0;
    for (let k = 0; k < 3; k++) {
      x += p.getX(index[i + k]) / 3;
      y += p.getY(index[i + k]) / 3;
      z += p.getZ(index[i + k]) / 3;
    }
    const ax = Math.abs(x);
    const inVisor = z > 0.025 + ax * 0.12 && y < 0.052 - ax * ax * 1.3 && y > -0.035 + (z - 0.12) * -0.1 + ax * ax;
    let g = 0;
    if (inVisor) g = 1;
    else if (y < -0.092 || (z > 0.13 && y < -0.045 && y > -0.07 && ax < 0.045)) g = 2;
    else if ((ax > 0.018 && ax < 0.042 && y > 0.06) || (ax > 0.09 && y < -0.01 && y > -0.045 - z * 0.3)) g = 3;
    groups[g].push(index[i], index[i + 1], index[i + 2]);
  }
  geo.setIndex(groups.flat());
  let start = 0;
  groups.forEach((list, i) => {
    geo.addGroup(start, list.length, i);
    start += list.length;
  });
  return (helmetGeo = geo);
}

/** Shoulder, elbow and wrist of the arm that leaves the bar to shoot. */
export function rightArm(posture) {
  const { shoulder, elbow, wrist } = geometry(posture).sides[0];
  return { shoulder, elbow, wrist };
}

/** A point on the rider's back, the way it faces and the way up the spine. `y` and `z` are for a tucked rider. */
function onBack(mesh, back, y, z) {
  const normal = new THREE.Vector3(...raise([0, HIP_Y + 0.73, HIP_Z - 0.68], back)).sub(new THREE.Vector3(0, HIP_Y, HIP_Z)).normalize();
  const spine = new THREE.Vector3(0, -normal.z, normal.y);
  const point = new THREE.Vector3(...raise([0, y, z], back));
  const hit = new THREE.Raycaster(point.clone().addScaledVector(normal, 0.4), normal.clone().negate()).intersectObject(mesh)[0];
  return { point: hit?.point ?? point, normal, spine };
}

function printName(rider, suit, back, name) {
  const art = canvasTexture(512, 144, (g) => {
    g.font = 'italic 900 112px "Avenir Next Condensed", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 12;
    g.strokeStyle = '#0b0b0d';
    g.strokeText(name, 256, 76, 490);
    g.fillStyle = '#ffffff';
    g.fillText(name, 256, 76, 490);
  });
  const { point, normal, spine } = onBack(suit, back, 1.215, -0.09);
  const frame = new THREE.Object3D();
  frame.up.copy(spine);
  frame.lookAt(normal);
  const decal = new THREE.Mesh(
    new DecalGeometry(suit, point, frame.rotation, new THREE.Vector3(0.29, 0.082, 0.14)),
    new THREE.MeshStandardMaterial({ map: art, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -4, emissive: 0xffffff, emissiveMap: art, emissiveIntensity: 0.25 }),
  );
  rider.add(decal);
}

/** A tucked rider in race leathers, with a rifle slung across the back. */
export function createRider(suitColor, accentColor, posture, name) {
  const shapes = geometry(posture);
  const rider = new THREE.Group();
  const leather = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.35,
    bumpMap: grain, bumpScale: 0.6,
  });
  const gloveMat = new THREE.MeshPhysicalMaterial({ color: 0x121214, roughness: 0.5, clearcoat: 0.3 });
  const bootMat = new THREE.MeshPhysicalMaterial({ color: 0x15151a, roughness: 0.35, clearcoat: 0.7 });
  const armor = new THREE.MeshPhysicalMaterial({ color: accentColor, roughness: 0.25, clearcoat: 1 });
  const slider = new THREE.MeshStandardMaterial({ color: 0x9a9a9e, roughness: 0.35, metalness: 0.7 });

  const add = (geo, mat, parent = rider) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const suit = add(liverySuit(shapes.suit, shapes.sides, shapes.back, suitColor, accentColor), leather);
  // The suit, gloves and boots can have a limb cut away while it kicks or aims.
  for (const mesh of [suit, add(shapes.gloves, gloveMat), add(shapes.boots, bootMat)]) mesh.userData.body = true;
  if (name) printName(rider, suit, shapes.back, name);

  // Slung low across the back, under the name.
  const { point, normal, spine } = onBack(suit, shapes.back, 1.0, -0.235);
  const rifle = createRifle();
  const along = new THREE.Vector3(0.95, 0, 0).addScaledVector(spine, 0.2).normalize();
  const flat = new THREE.Vector3().crossVectors(along, normal);
  rifle.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(normal, flat.crossVectors(along, normal), along));
  rifle.position.copy(point).addScaledVector(normal, 0.04).addScaledVector(along, -0.1);
  rifle.scale.setScalar(0.82);
  rifle.name = 'SlungRifle';
  rider.add(rifle);

  const pad = new THREE.SphereGeometry(1, 20, 14);
  for (const { s, knee, hand, elbow, ankle } of shapes.sides) {
    const k = add(pad, slider);
    k.position.set(knee[0] + s * 0.05, knee[1] - 0.01, knee[2] + 0.015);
    k.scale.set(0.018, 0.038, 0.048);
    const e = add(pad, armor);
    e.position.set(elbow[0] + s * 0.035, elbow[1], elbow[2]);
    e.scale.set(0.018, 0.036, 0.036);
    const g = add(pad, armor);
    g.position.set(hand[0] + s * 0.005, hand[1] + 0.042, hand[2] + 0.012);
    g.scale.set(0.038, 0.011, 0.018);
    const toe = add(pad, slider);
    toe.position.set(ankle[0] + s * 0.045, ankle[1] - 0.095, ankle[2] + 0.12);
    toe.scale.set(0.012, 0.018, 0.035);
  }

  const head = new THREE.Group();
  head.position.fromArray(raise([0, 1.385, 0.165], shapes.back));
  head.rotation.x = 0.1 - shapes.back * 0.2;
  add(helmetGeometry(), [
    new THREE.MeshPhysicalMaterial({ color: suitColor, roughness: 0.2, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 }),
    new THREE.MeshPhysicalMaterial({ color: 0x1a2233, roughness: 0.04, metalness: 1, iridescence: 0.8, iridescenceIOR: 1.8 }),
    gloveMat,
    armor,
  ], head);
  rider.add(head);
  return rider;
}
