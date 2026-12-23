import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { FRONT_Z, GRIPS, HEAD, REAR_Z, assembly, at, ball, box, drum, guard, mountSteering, ring, rod, shared, std, tube, vec, wheel } from './parts.js';
import { createScram } from './scram.js';
import { canvasTexture, loft } from './util.js';

// Royal Enfield lookalikes shaped in code, for personal play. Not exact replicas.
export const MODELS = {
  scram: {
    name: 'Scram 411', paint: 0xe60f08, stripe: 0x0e0e10, pose: 'upright', tank: 'round', engine: 'single', seat: 'bench', lamp: 'cowl',
    front: 0.335, rear: 0.32, wheels: 'spoke', guard: 'sport', exhaust: 'upswept', gaiters: true,
  },
  himalayan: {
    name: 'Himalayan', paint: 0x8b9089, stripe: 0x17181a, racks: true, pose: 'upright', tank: 'round', engine: 'single', seat: 'bench', lamp: 'screen',
    front: 0.355, rear: 0.32, wheels: 'spoke', guard: 'beak', exhaust: 'upswept', gaiters: true, crashBars: true,
  },
  classic: {
    name: 'Classic 350', paint: 0x7d0e14, stripe: 0xd9b45a, toolbox: true, pose: 'upright', tank: 'teardrop', engine: 'single', seat: 'solo', lamp: 'nacelle',
    front: 0.33, rear: 0.325, wheels: 'spoke', guard: 'deep', exhaust: 'low', chrome: true,
  },
  bullet: {
    name: 'Bullet 350', paint: 0x0a0a0c, stripe: 0xd9b45a, toolbox: true, chrome: true, pose: 'upright', tank: 'teardrop', engine: 'single', seat: 'bench', lamp: 'nacelle',
    front: 0.33, rear: 0.325, wheels: 'spoke', guard: 'deep', exhaust: 'low', pinstripe: true,
  },
  continental: {
    name: 'Continental GT 650', paint: 0x0f3a2a, stripe: 0xc9a85c, pose: 'sport', tank: 'long', engine: 'twin', seat: 'cafe', lamp: 'round',
    front: 0.32, rear: 0.32, wheels: 'spoke', guard: 'sport', exhaust: 'low', chrome: true,
  },
  interceptor: {
    name: 'Interceptor 650', paint: 0xd8520e, stripe: 0xf2efe6, brownSeat: true, pose: 'upright', tank: 'teardrop', engine: 'twin', seat: 'bench', lamp: 'round',
    front: 0.32, rear: 0.32, wheels: 'spoke', guard: 'sport', exhaust: 'low', chrome: true,
  },
  hunter: {
    name: 'Hunter 350', paint: 0x9aa0a6, stripe: 0xc81a1a, stubby: true, pose: 'upright', tank: 'round', engine: 'single', seat: 'bench', lamp: 'round',
    front: 0.31, rear: 0.31, wheels: 'alloy', guard: 'sport', exhaust: 'upswept',
  },
  meteor: {
    name: 'Meteor 350', paint: 0xe0a012, stripe: 0x141416, backrest: true, pose: 'cruiser', tank: 'teardrop', engine: 'single', seat: 'cruiser', lamp: 'round',
    front: 0.33, rear: 0.315, wheels: 'alloy', guard: 'deep', exhaust: 'low',
  },
};

export { GRIPS };

function engine(body, spec) {
  const twin = spec.engine === 'twin';
  const wide = twin ? 0.34 : 0.2;
  body.add(shared.engine, box(0.22, 0.2, 0.36, 0.08, [0, 0.4, 0.02]));
  for (const s of [-1, 1]) {
    body.add(shared.engine, drum([s * 0.12, 0.4, -0.02], 0.105, 0.04));
    body.add(spec.chrome ? shared.chrome : shared.alloy, drum([s * 0.142, 0.4, -0.02], 0.078, 0.014), drum([s * 0.135, 0.37, 0.13], 0.045, 0.02));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      body.add(shared.chrome, drum([s * 0.15, 0.4 + Math.sin(a) * 0.064, -0.02 + Math.cos(a) * 0.064], 0.006, 0.008, 8));
    }
  }
  // Air-cooled barrel: a core ringed with thin fins.
  const tilt = 0.14;
  body.add(shared.engine, box(wide * 0.62, 0.26, 0.14, 0.04, [0, 0.6, 0.11], [tilt, 0, 0]));
  for (let i = 0; i < 11; i++) {
    const y = 0.5 + i * 0.022;
    const grow = i > 7 ? 0.86 : 1;
    body.add(i % 11 === 10 ? shared.alloy : shared.engine,
      box(wide * grow, 0.007, 0.21 * grow, 0.003, [0, y, 0.1 + (y - 0.6) * tilt], [tilt, 0, 0]));
  }
  body.add(spec.chrome ? shared.chrome : shared.engine, box(wide * 0.66, 0.06, 0.15, 0.025, [0, 0.755, 0.135], [tilt, 0, 0]));
  body.add(shared.black, box(0.13, 0.11, 0.12, 0.04, [0, 0.62, -0.08]), tube([[0.04, 0.66, 0], [0.1, 0.62, -0.1], [0.09, 0.55, -0.2]], 0.022));
}

function exhaust(body, spec) {
  const metal = spec.chrome ? shared.chrome : shared.black;
  const sides = spec.engine === 'twin' ? [-1, 1] : [-1];
  for (const s of sides) {
    const up = spec.exhaust === 'upswept';
    body.add(spec.chrome ? shared.chrome : shared.alloy,
      tube([[s * 0.07, 0.68, 0.23], [s * 0.13, 0.55, 0.33], [s * 0.15, 0.33, 0.27], [s * 0.16, 0.28, 0.05], [s * 0.18, 0.3, -0.24]], 0.022, 48));
    const a = [s * 0.18, 0.3, -0.22];
    // The Hunter's silencer is short and stubby.
    const b = spec.stubby ? [s * 0.2, 0.36, -0.62] : up ? [s * 0.2, 0.52, -0.8] : [s * 0.2, 0.35, -0.96];
    body.add(metal, rod(a, b, spec.stubby ? 0.055 : 0.04, spec.stubby ? 0.07 : 0.055));
    body.add(shared.chrome, ring(b, spec.stubby ? 0.056 : 0.043, 0.009, [up ? 0.36 : 0.07, 0, 0]));
    body.add(shared.black, ball(b, [0.042, 0.042, 0.012]));
    if (!spec.chrome) body.add(shared.alloy, rod([s * 0.19, 0.36, -0.42], [s * 0.197, 0.45, -0.66], 0.062, 0.064));
  }
}

const TANKS = {
  teardrop: { path: [[0, 0.83, -0.1], [0, 0.9, 0.04], [0, 0.95, 0.2], [0, 0.93, 0.33], [0, 0.89, 0.4]], radii: [[0.05, 0.035], [0.115, 0.085], [0.17, 0.13], [0.135, 0.11], [0.04, 0.045]] },
  round: { path: [[0, 0.84, -0.1], [0, 0.92, 0.04], [0, 0.96, 0.19], [0, 0.94, 0.32], [0, 0.9, 0.39]], radii: [[0.07, 0.05], [0.14, 0.11], [0.175, 0.125], [0.15, 0.115], [0.05, 0.05]] },
  long: { path: [[0, 0.83, -0.16], [0, 0.87, 0], [0, 0.93, 0.16], [0, 0.93, 0.32], [0, 0.89, 0.4]], radii: [[0.07, 0.04], [0.1, 0.075], [0.165, 0.12], [0.145, 0.11], [0.05, 0.05]] },
};

function seat(body, spec, paint) {
  const pads = {
    bench: [[[0, 0.84, -0.09], [0, 0.82, -0.3], [0, 0.85, -0.48], [0, 0.875, -0.66]], [[0.07, 0.04], [0.14, 0.055], [0.12, 0.05], [0.08, 0.035]]],
    solo: [[[0, 0.85, -0.1], [0, 0.82, -0.26], [0, 0.845, -0.42]], [[0.07, 0.035], [0.155, 0.05], [0.09, 0.04]]],
    cafe: [[[0, 0.83, -0.13], [0, 0.815, -0.33], [0, 0.84, -0.48]], [[0.07, 0.035], [0.12, 0.045], [0.11, 0.045]]],
    cruiser: [[[0, 0.84, -0.09], [0, 0.79, -0.29], [0, 0.88, -0.46], [0, 0.86, -0.64]], [[0.07, 0.04], [0.16, 0.055], [0.09, 0.05], [0.09, 0.035]]],
  }[spec.seat];
  const hide = spec.brownSeat ? std({ color: 0x4a2716, roughness: 0.6, clearcoat: 0.2 }) : shared.leather;
  body.add(hide, loft(pads[0], pads[1], 30, 20));
  // Stitched ridges across the seat.
  for (let z = -0.45; z <= -0.14; z += 0.052) body.add(hide, at(new THREE.CapsuleGeometry(0.006, 0.17, 3, 8), [0, spec.seat === 'cruiser' ? 0.835 : 0.868, z], [0, 0, Math.PI / 2]));
  if (spec.seat === 'solo') {
    body.add(shared.leather, loft([[0, 0.86, -0.52], [0, 0.875, -0.64], [0, 0.86, -0.74]], [[0.06, 0.03], [0.1, 0.035], [0.06, 0.025]]));
    for (const s of [-1, 1]) body.add(shared.chrome, ring([s * 0.09, 0.76, -0.4], 0.028, 0.006), ring([s * 0.09, 0.73, -0.4], 0.028, 0.006));
  }
  if (spec.seat === 'cafe') body.add(paint, loft([[0, 0.855, -0.47], [0, 0.89, -0.6], [0, 0.88, -0.76]], [[0.11, 0.05], [0.105, 0.065], [0.035, 0.03]]));
}

function lettering(text, sub, color) {
  return canvasTexture(512, 160, (g) => {
    g.textAlign = 'center';
    g.fillStyle = color;
    g.font = `italic 700 ${sub ? 58 : 66}px Georgia, serif`;
    g.fillText(text, 256, sub ? 70 : 100);
    if (sub) {
      g.font = '600 34px "Avenir Next Condensed", sans-serif';
      g.fillText(sub, 256, 126);
    }
  });
}

/** Projects artwork onto both sides of a curved part. */
function decals(group, mesh, texture, y, z, width, height) {
  const mat = new THREE.MeshPhysicalMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.3, clearcoat: 1 });
  mesh.updateMatrixWorld(true);
  for (const s of [-1, 1]) {
    const geo = new DecalGeometry(mesh, new THREE.Vector3(s * 0.16, y, z), new THREE.Euler(0, (s * Math.PI) / 2, 0), new THREE.Vector3(width, height, 0.14));
    group.add(new THREE.Mesh(geo, mat));
  }
}

/** Builds a bike facing +Z with `Fork`, `Wheel_Front` and `Wheel_Rear` parts that can move. */
export function createEnfield(key) {
  // The player's bike is modeled from photos in its own file.
  if (key === 'scram') return createScram();
  const spec = MODELS[key];
  const { paint: color, stripe: trim } = spec;
  const paint = std({ color, metalness: 0.4, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04 });
  const paint2 = std({ color: trim, metalness: 0.4, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 });
  const body = assembly();
  const fork = assembly();
  const frontAxle = [0, spec.front, FRONT_Z];
  const rearAxle = [0, spec.rear, REAR_Z];
  const head = HEAD.toArray();

  engine(body, spec);
  exhaust(body, spec);
  seat(body, spec, paint);

  // Frame, swingarm, shocks and chain.
  for (const s of [-1, 1]) {
    body.add(shared.black,
      tube([head, [s * 0.08, 0.86, 0.2], [s * 0.11, 0.79, -0.12], [s * 0.12, 0.79, -0.5], [s * 0.09, 0.82, -0.75]], 0.022),
      tube([head, [s * 0.05, 0.62, 0.34], [s * 0.1, 0.27, 0.2], [s * 0.11, 0.26, -0.12], [s * 0.11, 0.44, -0.24], [s * 0.11, 0.79, -0.2]], 0.021),
      rod([s * 0.12, 0.42, -0.22], [s * 0.11, spec.rear, REAR_Z], 0.028, 0.022),
      rod([s * 0.11, 0.44, -0.24], [s * 0.12, 0.78, -0.45], 0.016),
      box(0.03, 0.03, 0.09, 0.01, [s * 0.19, spec.pose === 'cruiser' ? 0.36 : 0.37, spec.pose === 'cruiser' ? 0.28 : spec.pose === 'sport' ? -0.18 : -0.06]),
      rod([s * 0.1, 0.33, spec.pose === 'cruiser' ? 0.24 : -0.08], [s * 0.21, 0.37, spec.pose === 'cruiser' ? 0.28 : spec.pose === 'sport' ? -0.18 : -0.06], 0.012),
    );
    // Twin rear shocks for the classics, hidden mono-shock style otherwise.
    if (spec.guard === 'deep' || spec.engine === 'twin') {
      body.add(shared.chrome, rod([s * 0.135, 0.79, -0.53], [s * 0.135, spec.rear + 0.02, REAR_Z + 0.02], 0.016));
      for (let i = 0; i < 9; i++) body.add(shared.chrome, ring([s * 0.135, 0.73 - i * 0.026, -0.548 - i * 0.008], 0.028, 0.005, [Math.PI / 2 - 0.3, 0, 0]));
    }
  }
  body.add(shared.engine, drum([0.095, spec.rear, REAR_Z], 0.1, 0.012), drum([0.1, 0.4, -0.16], 0.04, 0.016));
  body.add(shared.black, rod([0.1, 0.44, -0.16], [0.095, spec.rear + 0.1, REAR_Z], 0.008), rod([0.1, 0.36, -0.16], [0.095, spec.rear - 0.1, REAR_Z], 0.008));
  if (spec.crashBars) {
    for (const s of [-1, 1]) {
      body.add(shared.black, tube([[s * 0.1, 0.72, 0.36], [s * 0.25, 0.74, 0.34], [s * 0.24, 0.5, 0.3], [s * 0.13, 0.38, 0.24]], 0.016),
        tube([[s * 0.13, 0.98, 0.36], [s * 0.22, 0.95, 0.34], [s * 0.21, 0.8, 0.3], [s * 0.1, 0.74, 0.36]], 0.014));
    }
  }

  if (spec.racks) {
    // The Himalayan's frames beside the tank, and its luggage rack.
    for (const s of [-1, 1]) {
      body.add(shared.black, tube([[s * 0.17, 0.99, 0.36], [s * 0.23, 1.0, 0.45], [s * 0.24, 0.82, 0.47], [s * 0.21, 0.74, 0.34], [s * 0.19, 0.84, 0.28], [s * 0.17, 0.99, 0.36]], 0.015));
      body.add(shared.black, rod([s * 0.1, 0.9, -0.64], [s * 0.1, 0.93, -0.95], 0.012));
    }
    for (const z of [-0.72, -0.83, -0.94]) body.add(shared.black, rod([-0.1, 0.92, z], [0.1, 0.92, z], 0.01));
  }
  if (spec.toolbox) {
    // Oval toolboxes of the classic models.
    for (const s of [-1, 1]) {
      body.add(paint, ball([s * 0.135, 0.62, -0.3], [0.035, 0.1, 0.16]));
      body.add(shared.chrome, ball([s * 0.17, 0.62, -0.3], [0.006, 0.022, 0.022]));
    }
  }
  if (spec.backrest) {
    body.add(shared.chrome, tube([[0.1, 0.84, -0.68], [0.09, 1.08, -0.76], [0, 1.12, -0.77], [-0.09, 1.08, -0.76], [-0.1, 0.84, -0.68]], 0.014));
    body.add(shared.leather, ball([0, 1.05, -0.74], [0.09, 0.055, 0.03]));
  }

  // Side panels, mudguards, lamps at the back.
  for (const s of [-1, 1]) body.add(paint, box(0.035, 0.15, 0.24, 0.016, [s * 0.125, 0.69, -0.24], [-0.12, 0, 0]));
  const deep = spec.guard === 'deep';
  body.add(deep ? paint : shared.black, guard(rearAxle, spec.rear + 0.07, deep ? 0.75 : 1.25, deep ? 2.85 : 2.5, deep ? 0.21 : 0.17, deep ? 0.075 : 0.035));
  body.add(paint, loft([[0, 0.8, -0.56], [0, 0.82, -0.72], [0, 0.79, -0.86]], [[0.1, 0.03], [0.085, 0.035], [0.035, 0.02]]));
  const tailZ = deep ? -1.02 : -0.9;
  const tailY = deep ? 0.6 : 0.8;
  body.add(shared.black, box(0.09, 0.06, 0.045, 0.018, [0, tailY, tailZ + 0.015]), rod([0, tailY - 0.02, tailZ], [0, 0.55, -1.02], 0.012));
  body.add(shared.tail, ball([0, tailY, tailZ - 0.01], [0.032, 0.022, 0.018]));
  body.add(std({ color: 0xf2f2ee, roughness: 0.5 }), box(0.2, 0.1, 0.008, 0.003, [0, 0.52, -1.04], [0.15, 0, 0]));
  for (const s of [-1, 1]) {
    body.add(shared.black, rod([0, tailY - 0.02, tailZ + 0.06], [s * 0.15, tailY - 0.02, tailZ + 0.04], 0.008));
    body.add(shared.amber, ball([s * 0.16, tailY - 0.02, tailZ + 0.04], [0.028, 0.02, 0.03]));
  }
  if (spec.seat === 'bench') body.add(shared.black, tube([[0.12, 0.86, -0.56], [0.11, 0.9, -0.82], [0, 0.9, -0.88], [-0.11, 0.9, -0.82], [-0.12, 0.86, -0.56]], 0.014));

  // Tank with its own mesh so artwork can be projected onto it.
  const tankShape = TANKS[spec.tank];
  const tank = new THREE.Mesh(loft(tankShape.path, tankShape.radii, 40, 36), paint);
  if (key === 'interceptor' || key === 'hunter' || key === 'classic') {
    for (const s of [-1, 1]) body.add(paint2, loft(tankShape.path.slice(1, 4).map(([x, y, z], i) => [s * tankShape.radii[i + 1][0] * 0.95, y - 0.045, z]), [[0.004, 0.008], [0.008, 0.024], [0.004, 0.008]], 24, 10));
  }
  body.add(shared.chrome, at(new THREE.CylinderGeometry(0.038, 0.042, 0.022, 20), [0, spec.tank === 'long' ? 1.052 : 1.082, 0.2]));
  body.add(paint2, loft(tankShape.path.map(([x, y, z], i) => [x, y + tankShape.radii[i][1] - 0.008, z]), tankShape.radii.map(([rx]) => [rx * 0.16, 0.012]), 40, 12));
  for (const s of [-1, 1]) body.add(shared.rubber, ball([s * (spec.tank === 'long' ? 0.11 : 0.135), 0.89, 0.06], [0.026, 0.05, 0.085]));

  // Front end: everything here turns with the handlebar.
  const grip = GRIPS[spec.pose];
  for (const s of [-1, 1]) {
    const top = [s * 0.095, HEAD.y + 0.05, HEAD.z - 0.025];
    const bottom = [s * 0.095, spec.front, FRONT_Z];
    const mid = vec(bottom).lerp(vec(top), 0.42).toArray();
    fork.add(shared.chrome, rod(mid, top, 0.022));
    fork.add(shared.black, rod(bottom, mid, 0.033, 0.03));
    if (spec.gaiters) {
      for (let i = 0; i < 9; i++) {
        const p = vec(mid).lerp(vec(top), i * 0.075).toArray();
        fork.add(shared.rubber, ring(p, 0.028, 0.008, [Math.PI / 2 - 0.46, 0, 0]));
      }
    }
    // Handlebar, grips, levers and mirrors.
    const g = [s * grip[0], grip[1], grip[2]];
    fork.add(shared.black, tube([[0, 1.02, 0.4], [s * 0.09, 1.04, 0.39], [s * 0.19, grip[1], grip[2] + 0.04], g], 0.014));
    fork.add(shared.rubber, rod([g[0] - s * 0.06, g[1], g[2] + 0.008], [g[0] + s * 0.055, g[1], g[2] - 0.008], 0.022));
    fork.add(shared.alloy, tube([[g[0] - s * 0.09, g[1], g[2] + 0.03], [g[0] - s * 0.02, g[1] - 0.008, g[2] + 0.075], [g[0] + s * 0.04, g[1] - 0.012, g[2] + 0.062]], 0.007));
    fork.add(shared.black, rod([g[0] - s * 0.11, g[1], g[2] + 0.02], [s * 0.37, grip[1] + 0.15, grip[2] + 0.03], 0.007));
    fork.add(spec.chrome ? shared.chrome : shared.black, ball([s * 0.39, grip[1] + 0.165, grip[2] + 0.03], [0.062, 0.038, 0.022]));
    fork.add(shared.black, rod([s * 0.095, 0.9, 0.475], [s * 0.19, 0.9, 0.49], 0.008));
    fork.add(shared.amber, ball([s * 0.2, 0.9, 0.49], [0.024, 0.022, 0.032]));
  }
  fork.add(shared.black, box(0.25, 0.035, 0.07, 0.014, [0, 1.0, 0.405], [-0.46, 0, 0]), box(0.25, 0.04, 0.07, 0.014, [0, 0.82, 0.495], [-0.46, 0, 0]));
  fork.add(shared.alloy, box(0.05, 0.08, 0.11, 0.02, [-0.075, spec.front + 0.07, FRONT_Z - 0.11], [-0.5, 0, 0]));

  const lampAt = [0, 0.93, 0.555];
  fork.add(spec.lamp === 'nacelle' ? paint : shared.black, ball([0, 0.93, 0.53], [0.098, 0.098, 0.085]));
  fork.add(shared.chrome, ring([0, 0.93, 0.598], 0.074, 0.012, [0, 0, 0]));
  fork.add(shared.lens, ball([0, 0.93, 0.597], [0.068, 0.068, 0.026]));
  if (spec.lamp === 'nacelle') {
    fork.add(paint, box(0.19, 0.09, 0.14, 0.04, [0, 0.985, 0.49]));
    for (const s of [-1, 1]) fork.add(shared.lens, ball([s * 0.095, 0.965, 0.585], [0.017, 0.017, 0.012]));
  }
  if (spec.lamp === 'cowl') {
    // The Scram's painted shroud around the headlight.
    fork.add(paint, ring([0, 0.93, 0.565], 0.102, 0.022, [0, 0, 0]));
    for (const s of [-1, 1]) fork.add(paint, box(0.03, 0.11, 0.09, 0.014, [s * 0.108, 0.925, 0.525], [0, s * 0.2, 0]));
  }
  if (spec.lamp === 'screen') {
    fork.add(shared.smoke, loft([[0, 1.02, 0.555], [0, 1.15, 0.51], [0, 1.27, 0.46]], [[0.11, 0.004], [0.12, 0.004], [0.08, 0.004]], 16, 20));
    fork.add(shared.black, tube([[0.13, 0.86, 0.52], [0.13, 1.03, 0.55], [0, 1.06, 0.57], [-0.13, 1.03, 0.55], [-0.13, 0.86, 0.52]], 0.012));
  }
  fork.add(shared.black, drum([0.07, 1.085, 0.435], 0.038, 0.03), drum([-0.03, 1.07, 0.445], 0.028, 0.03));
  fork.add(shared.chrome, ring([0.07, 1.1, 0.435], 0.036, 0.004, [Math.PI / 2, 0, 0]));

  if (spec.guard === 'deep') {
    fork.add(paint, guard(frontAxle, spec.front + 0.045, 0.35, 2.55, 0.17, 0.065));
  } else {
    fork.add(paint, guard(frontAxle, spec.front + 0.045, 0.75, 2.3, 0.14, 0.04));
  }
  if (spec.guard === 'beak') fork.add(paint, loft([[0, 0.83, 0.55], [0, 0.82, 0.72], [0, 0.77, 0.86]], [[0.1, 0.03], [0.08, 0.02], [0.02, 0.008]]));

  const bodyGroup = body.build('Body');
  bodyGroup.add(tank);
  const pale = new THREE.Color(color).getHSL({}).l > 0.55;
  decals(bodyGroup, tank, lettering('Royal Enfield', null, spec.pinstripe ? '#d9b45a' : pale ? '#1a1a1e' : '#f4f1ea'), 0.945, 0.2, 0.25, 0.078);
  const panel = canvasTexture(512, 160, (g) => {
    g.fillStyle = pale ? '#141418' : '#e8e4da';
    g.textAlign = 'center';
    g.font = 'italic 800 74px "Avenir Next Condensed", sans-serif';
    g.fillText(spec.name.toUpperCase(), 256, 106, 490);
  });
  const panelMat = new THREE.MeshBasicMaterial({ map: panel, transparent: true, depthWrite: false, color: 0xbbbbbb });
  for (const s of [-1, 1]) {
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.059), panelMat);
    label.position.set(s * 0.1435, 0.69, -0.24);
    label.rotation.set(0, (s * Math.PI) / 2, 0);
    bodyGroup.add(label);
  }

  const front = wheel(spec.front, spec.wheels, 0.1, 1).build('Wheel_Front');
  const rear = wheel(spec.rear, spec.wheels, 0.13, -1).build('Wheel_Rear');
  return mountSteering(bodyGroup, fork, front, rear, frontAxle, rearAxle);
}

