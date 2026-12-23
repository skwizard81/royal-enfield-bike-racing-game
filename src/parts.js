import * as THREE from 'three';
import { MOBILE } from './device.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Right-hand grip position for each riding posture. */
// Phones build every round part with fewer faces.
const faces = (n) => (MOBILE ? Math.max(6, Math.round(n * 0.4)) : n);

export const GRIPS = { upright: [0.34, 1.085, 0.25], sport: [0.29, 0.95, 0.36], cruiser: [0.37, 1.09, 0.17] };

export const FRONT_Z = 0.73;
export const REAR_Z = -0.69;
export const HEAD = new THREE.Vector3(0, 0.96, 0.43);

export const std = (o) => new THREE.MeshPhysicalMaterial(o);
export const shared = {
  chrome: std({ color: 0xdfe3e8, metalness: 1, roughness: 0.1 }),
  black: std({ color: 0x101012, metalness: 0.5, roughness: 0.42, clearcoat: 0.4 }),
  engine: std({ color: 0x1b1c1f, metalness: 0.75, roughness: 0.4 }),
  alloy: std({ color: 0x8d9096, metalness: 0.9, roughness: 0.32 }),
  rubber: std({ color: 0x0c0c0d, roughness: 0.92 }),
  leather: std({ color: 0x17110e, roughness: 0.62, clearcoat: 0.15 }),
  lens: std({ color: 0xfff4da, emissive: 0xffe2b0, emissiveIntensity: 1.6, roughness: 0.05 }),
  tail: std({ color: 0x70080a, emissive: 0xff1a10, emissiveIntensity: 3.5, roughness: 0.15 }),
  amber: std({ color: 0xd87a08, emissive: 0xff8a00, emissiveIntensity: 0.6, roughness: 0.15 }),
  smoke: std({ color: 0x222831, roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
};

export const vec = (p) => new THREE.Vector3(...p);

export function at(geo, p, rot = [0, 0, 0], scale = [1, 1, 1]) {
  geo.applyMatrix4(new THREE.Matrix4().compose(vec(p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), vec(scale)));
  return geo;
}

export const tube = (points, r, segs = 32) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(vec), false, 'catmullrom', 0.3), faces(segs), r, faces(10));

/** Straight round bar from `a` to `b`. */
export function rod(a, b, r, r2 = r, sides = 16) {
  const dir = vec(b).sub(vec(a));
  const g = new THREE.CylinderGeometry(r2, r, dir.length(), faces(sides));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
  return at(g, vec(a).addScaledVector(dir, 0.5).toArray());
}

export const box = (w, h, d, r, p, rot) => at(new RoundedBoxGeometry(w, h, d, MOBILE ? 1 : 3, r), p, rot);
export const ball = (p, scale, sides = 24) => at(new THREE.SphereGeometry(1, faces(sides), faces(sides * 0.7)), p, [0, 0, 0], scale);
/** Disc or drum whose axis runs across the bike. */
export const drum = (p, r, width, sides = 32) => at(new THREE.CylinderGeometry(r, r, width, faces(sides)), p, [0, 0, Math.PI / 2]);
export const ring = (p, r, t, rot = [0, Math.PI / 2, 0]) => at(new THREE.TorusGeometry(r, t, faces(10), faces(48)), p, rot);

/** Mudguard: a curved band wrapped around a wheel, angles measured from the front toward the top. */
export function guard(center, radius, from, to, width, droop) {
  const pos = [];
  const idx = [];
  const A = 28;
  const W = 10;
  for (let i = 0; i <= A; i++) {
    const a = from + ((to - from) * i) / A;
    for (let j = 0; j <= W; j++) {
      const u = (j / W) * 2 - 1;
      const r = radius - droop * u * u;
      pos.push(center[0] + (u * width) / 2, center[1] + Math.sin(a) * r, center[2] + Math.cos(a) * r);
      if (i < A && j < W) {
        const k = i * (W + 1) + j;
        idx.push(k, k + W + 1, k + 1, k + 1, k + W + 1, k + W + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Collects parts by material, then merges them so each bike needs few draw calls. */
export function assembly() {
  const lists = new Map();
  return {
    add(material, ...geos) {
      if (!lists.has(material)) lists.set(material, []);
      for (const g of geos) {
        const flat = g.index ? g.toNonIndexed() : g;
        for (const name of Object.keys(flat.attributes)) if (name !== 'position' && name !== 'normal') flat.deleteAttribute(name);
        lists.get(material).push(flat);
      }
    },
    build(name, matrix) {
      const group = new THREE.Group();
      group.name = name;
      for (const [material, geos] of lists) {
        const merged = mergeGeometries(geos);
        if (matrix) merged.applyMatrix4(matrix);
        group.add(new THREE.Mesh(merged, material));
      }
      return group;
    },
  };
}

export function wheel(radius, kind, width, disc, { knobby, pinstripe } = {}) {
  const w = assembly();
  const tyre = width / 2;
  const rim = radius - tyre * 1.45;
  const profile = [];
  for (let i = 0; i <= 20; i++) {
    const a = -Math.PI * 0.82 + (i / 20) * Math.PI * 1.64;
    profile.push(new THREE.Vector2(radius - tyre * 1.3 + Math.cos(a) * tyre * 1.3, Math.sin(a) * tyre));
  }
  w.add(shared.rubber, at(new THREE.LatheGeometry(profile, faces(56)), [0, 0, 0], [0, 0, Math.PI / 2]));
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    for (const s of [-1, 1]) {
      if (knobby) {
        // Block tread of a dual-sport tyre, staggered between the two halves.
        const b = a + (s > 0 ? Math.PI / 44 : 0);
        w.add(shared.rubber, box(tyre * 0.72, 0.022, 0.033, 0.004, [s * tyre * 0.45, Math.sin(b) * (radius - 0.008), Math.cos(b) * (radius - 0.008)], [Math.PI / 2 - b, s * 0.45, 0]));
        continue;
      }
      w.add(shared.rubber, box(tyre * 0.75, 0.012, 0.028, 0.004, [s * tyre * 0.42, Math.sin(a) * (radius - 0.006), Math.cos(a) * (radius - 0.006)], [Math.PI / 2 - a, 0, 0]));
    }
  }
  if (pinstripe) for (const s of [-1, 1]) w.add(pinstripe, ring([s * tyre * 0.96, 0, 0], rim - 0.026, 0.0055));
  for (const s of [-1, 1]) w.add(kind === 'alloy' || pinstripe ? shared.black : shared.alloy, ring([s * tyre * 0.55, 0, 0], rim, 0.011));
  w.add(shared.black, at(new THREE.CylinderGeometry(rim, rim, tyre * 1.1, faces(48), 1, true), [0, 0, 0], [0, 0, Math.PI / 2]));
  w.add(shared.engine, drum([0, 0, 0], 0.052, width * 1.25));
  w.add(shared.chrome, drum([0, 0, 0], 0.016, width * 1.9, 12));
  if (kind === 'alloy') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      w.add(shared.black, rod([0, Math.sin(a) * 0.045, Math.cos(a) * 0.045], [0, Math.sin(a + 0.28) * rim, Math.cos(a + 0.28) * rim], 0.014, 0.01, 8));
    }
  } else {
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const s = i % 2 ? 1 : -1;
      const b = a + (i % 4 < 2 ? 0.5 : -0.5);
      w.add(pinstripe ? shared.alloy : shared.chrome, rod([s * 0.045, Math.sin(a) * 0.05, Math.cos(a) * 0.05], [s * 0.008, Math.sin(b) * rim, Math.cos(b) * rim], 0.0022, 0.0022, 5));
    }
  }
  if (disc) {
    const x = disc * (tyre + 0.012);
    w.add(shared.alloy, at(new THREE.RingGeometry(0.085, 0.14, faces(48)), [x, 0, 0], [0, Math.PI / 2, 0]));
    w.add(shared.alloy, at(new THREE.RingGeometry(0.085, 0.14, faces(48)), [x, 0, 0], [0, -Math.PI / 2, 0]));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      w.add(shared.black, rod([x, 0, 0], [x, Math.sin(a) * 0.09, Math.cos(a) * 0.09], 0.01, 0.007, 8));
    }
  }
  return w;
}

/** Puts the front wheel and fork on a raked pivot so steering and wheel spin work. */
export function mountSteering(bodyGroup, fork, front, rear, frontAxle, rearAxle) {
  const rake = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.464);
  const toFork = new THREE.Matrix4().compose(HEAD, rake, new THREE.Vector3(1, 1, 1)).invert();
  const forkGroup = fork.build('Fork', toFork);
  forkGroup.position.copy(HEAD);
  forkGroup.quaternion.copy(rake);
  front.position.fromArray(frontAxle).applyMatrix4(toFork);
  front.quaternion.copy(rake).invert();
  forkGroup.add(front);
  rear.position.fromArray(rearAxle);
  const root = new THREE.Group();
  root.add(bodyGroup, forkGroup, rear);
  return root;
}
