import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { FRONT_Z, GRIPS, HEAD, REAR_Z, assembly, at, ball, box, drum, guard, mountSteering, ring, rod, shared, std, tube, wheel } from './parts.js';
import { canvasTexture, loft } from './util.js';

// Modeled on the owner's Scram 411 photos, with the add-ons fitted to that bike.
// The bike faces +Z, so its right side (exhaust) is -X and its left side (chain) is +X.
const R = -1;
const L = 1;
const FRONT_R = 0.335;
const REAR_R = 0.325;
export const SEAT_DROP = 0.035;

const mats = {
  red: std({ color: 0xffffff, roughness: 0.34, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.03, envMapIntensity: 0.22, emissive: 0x240100 }),
  fins: std({ color: 0x060607, roughness: 0.6, metalness: 0.15, envMapIntensity: 0.35 }),
  plastic: std({ color: 0x0e0e10, roughness: 0.62, metalness: 0.15 }),
  seat: std({ color: 0x121214, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
  bronze: std({ color: 0x8a6a48, roughness: 0.38, metalness: 0.95 }),
  steel: std({ color: 0x9c845a, roughness: 0.3, metalness: 1 }),
  silver: std({ color: 0xa9aaa6, roughness: 0.45, metalness: 0.85 }),
  gold: std({ color: 0xb08a48, roughness: 0.35, metalness: 0.9 }),
  stripe: std({ color: 0xc8140f, roughness: 0.35 }),
  plate: std({ color: 0xf1f1ec, roughness: 0.45 }),
  mirror: std({ color: 0xcfd6dd, roughness: 0.02, metalness: 1 }),
};

/** Red paint with the black band and mountain graphic, drawn as seen from the side. */
function tankArt() {
  // 2000 px per meter; x is z from -0.15, y runs down from a height of 1.02.
  return canvasTexture(1100, 560, (g) => {
    g.fillStyle = '#dc1004';
    g.fillRect(0, 0, 1100, 560);
    g.strokeStyle = '#0c0c0e';
    for (const [x, width] of [[0, 46], [-44, 10]]) {
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(718 + x, -20);
      g.lineTo(596 + x, 580);
      g.stroke();
    }
    g.fillStyle = '#0c0c0e';
    g.lineWidth = 9;
    g.lineJoin = 'miter';
    g.beginPath();
    [[105, 450], [185, 385], [215, 400], [285, 310], [335, 385], [370, 360], [420, 325], [500, 440]].forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    for (const peak of [[[285, 310], [250, 372], [280, 355], [296, 385], [305, 362], [335, 385]], [[420, 325], [385, 362], [412, 357], [425, 392], [440, 372], [462, 385]]]) {
      g.beginPath();
      peak.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.fill();
    }
  });
}

/** Each section is [z, bottomY, shoulderY, topY, bottomW, shoulderW, topW]. */
function tankGeometry() {
  const sections = [
    [-0.15, 0.775, 0.79, 0.812, 0.04, 0.06, 0.035],
    [-0.06, 0.755, 0.82, 0.885, 0.095, 0.135, 0.075],
    [0.05, 0.75, 0.865, 0.962, 0.12, 0.18, 0.1],
    [0.17, 0.745, 0.9, 1.012, 0.128, 0.2, 0.11],
    [0.29, 0.75, 0.9, 1.004, 0.118, 0.192, 0.105],
    [0.37, 0.79, 0.88, 0.955, 0.075, 0.14, 0.078],
    [0.4, 0.84, 0.875, 0.912, 0.03, 0.06, 0.04],
  ];
  const fine = [];
  for (let i = 0; i < sections.length - 1; i++) {
    const [a, b, c, d] = [sections[Math.max(i - 1, 0)], sections[i], sections[i + 1], sections[Math.min(i + 2, sections.length - 1)]];
    for (let t = 0; t < 1; t += 0.2) {
      fine.push(b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t + (3 * v - a[k] - 3 * c[k] + d[k]) * t * t * t)));
    }
  }
  fine.push(sections[sections.length - 1]);
  const rows = fine.map(([z, yb, ys, yt, wb, ws, wt]) => {
    const half = [[0, yb], [wb, yb], [ws * 0.96, yb + (ys - yb) * 0.45], [ws, ys], [ws * 0.88, ys + (yt - ys) * 0.55], [wt, yt - 0.01], [wt * 0.55, yt], [0, yt + 0.004]];
    const other = half.slice(1, -1).reverse().map(([x, y]) => [-x, y]);
    return [...half, ...other].map(([x, y]) => [x, y, z]);
  });
  const pos = [];
  const n = rows[0].length;
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      pos.push(...rows[i][j], ...rows[i][k], ...rows[i + 1][j], ...rows[i][k], ...rows[i + 1][k], ...rows[i + 1][j]);
    }
  }
  for (const [row, flip] of [[rows[0], true], [rows[rows.length - 1], false]]) {
    for (let j = 1; j < n - 1; j++) pos.push(...row[0], ...row[flip ? j + 1 : j], ...row[flip ? j : j + 1]);
  }
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) uv.push((pos[i + 2] + 0.15) / 0.55, (pos[i + 1] - 0.74) / 0.28);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // Keeps the folds of the tank crisp while the panels between them stay smooth.
  return toCreasedNormals(g, 0.6);
}

function panelArt() {
  return canvasTexture(640, 280, (g) => {
    g.fillStyle = '#f2f2f2';
    g.font = '700 38px "Avenir Next Condensed", sans-serif';
    g.fillText('HIMALAYAN', 62, 92);
    g.save();
    g.translate(40, 104);
    g.transform(1, 0, -0.32, 1, 24, 0);
    g.fillStyle = '#d5141a';
    g.fillRect(0, 0, 340, 76);
    g.fillStyle = '#0d0d0f';
    g.font = 'italic 900 66px "Avenir Next Condensed", sans-serif';
    g.fillText('SCRAM', 30, 62, 280);
    g.fillStyle = '#d5141a';
    g.font = 'italic 900 100px "Avenir Next Condensed", sans-serif';
    g.fillText('4', 352, 76);
    for (const x of [430, 478]) g.fillRect(x, 0, 30, 76);
    g.restore();
  });
}

function logoArt() {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = '#f4f4f0';
    g.beginPath();
    g.arc(128, 128, 122, 0, 7);
    g.fill();
    g.fillStyle = '#101012';
    g.textAlign = 'center';
    g.font = '900 168px Georgia, serif';
    g.fillText('R', 128, 186);
    for (let i = 0; i < 3; i++) {
      g.fillRect(20 + i * 8, 86 + i * 30, 46, 14);
      g.fillRect(190 - i * 8, 86 + i * 30, 46, 14);
    }
  });
}

/** Flat artwork on a plane facing left (+1) or right (-1). */
function sticker(group, texture, side, p, width, height) {
  const mat = new THREE.MeshStandardMaterial({ map: texture, transparent: true, alphaTest: 0.05, roughness: 0.4 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  m.position.set(...p);
  m.rotation.y = (side * Math.PI) / 2;
  group.add(m);
}

export function createScram() {
  const body = assembly();
  const fork = assembly();
  const head = HEAD.toArray();
  const frontAxle = [0, FRONT_R, FRONT_Z];
  const rearAxle = [0, REAR_R, REAR_Z];

  // The tank is its own mesh: merging it with other parts would drop its texture coordinates.
  body.add(mats.plastic, at(new THREE.CylinderGeometry(0.048, 0.052, 0.014, 28), [0, 1.016, 0.2]));
  body.add(shared.alloy, at(new THREE.TorusGeometry(0.036, 0.003, 8, 32), [0, 1.024, 0.2], [Math.PI / 2, 0, 0]));
  // Black cheeks under the front of the tank.
  for (const s of [L, R]) {
    body.add(mats.plastic, box(0.07, 0.165, 0.175, 0.035, [s * 0.176, 0.738, 0.3], [-0.2, s * 0.12, s * 0.08]));
    body.add(mats.plastic, rod([s * 0.212, 0.72, 0.27], [s * 0.212, 0.76, 0.34], 0.008));
  }

  // One long stepped seat, grab rail and tail lamp.
  body.add(mats.seat, loft(
    [[0, 0.802, -0.12], [0, 0.765, -0.26], [0, 0.776, -0.4], [0, 0.826, -0.54], [0, 0.846, -0.7]],
    [[0.07, 0.03], [0.122, 0.05], [0.118, 0.055], [0.135, 0.05], [0.085, 0.035]], 40, 28));
  body.add(shared.black, tube([[0.14, 0.792, -0.48], [0.155, 0.852, -0.6], [0.13, 0.878, -0.76], [0, 0.882, -0.82], [-0.13, 0.878, -0.76], [-0.155, 0.852, -0.6], [-0.14, 0.792, -0.48]], 0.015, 72));
  body.add(mats.plastic, box(0.16, 0.085, 0.14, 0.03, [0, 0.808, -0.72]));
  body.add(shared.tail, box(0.105, 0.045, 0.03, 0.018, [0, 0.815, -0.795]));
  // Rear mudguard, long plate holder, plate and indicators.
  body.add(mats.plastic, guard(rearAxle, REAR_R + 0.05, 1.5, 2.55, 0.17, 0.04));
  body.add(mats.plastic, loft([[0, 0.785, -0.66], [0, 0.752, -0.84], [0, 0.68, -0.98], [0, 0.57, -1.03]], [[0.1, 0.035], [0.085, 0.028], [0.05, 0.02], [0.035, 0.014]]));
  body.add(mats.plate, box(0.2, 0.1, 0.008, 0.003, [0, 0.55, -1.05], [0.16, 0, 0]));
  for (const s of [L, R]) {
    body.add(shared.black, rod([0, 0.72, -0.94], [s * 0.15, 0.72, -0.95], 0.009));
    body.add(shared.amber, ball([s * 0.165, 0.72, -0.952], [0.026, 0.018, 0.03]));
  }

  // Engine: finned barrel, head, round covers and a silver bash plate.
  body.add(mats.fins, box(0.22, 0.2, 0.36, 0.08, [0, 0.41, 0.02]), box(0.13, 0.26, 0.14, 0.04, [0, 0.61, 0.11], [0.14, 0, 0]), box(0.14, 0.07, 0.17, 0.03, [0, 0.765, 0.135], [0.14, 0, 0]));
  for (let i = 0; i < 12; i++) {
    const y = 0.5 + i * 0.021;
    body.add(mats.fins, box(i > 8 ? 0.18 : 0.215, 0.007, i > 8 ? 0.19 : 0.22, 0.003, [0, y, 0.1 + (y - 0.6) * 0.14], [0.14, 0, 0]));
  }
  body.add(mats.fins, drum([R * 0.12, 0.41, -0.02], 0.14, 0.05, 48), drum([L * 0.12, 0.41, -0.02], 0.108, 0.05, 48), drum([R * 0.13, 0.33, 0.13], 0.048, 0.03));
  body.add(shared.engine, ring([R * 0.147, 0.41, -0.02], 0.112, 0.006), ring([L * 0.147, 0.41, -0.02], 0.085, 0.006));
  body.add(mats.silver, box(0.2, 0.035, 0.3, 0.015, [0, 0.265, 0.09], [-0.06, 0, 0]), box(0.18, 0.11, 0.03, 0.012, [0, 0.315, 0.235], [-0.55, 0, 0]));
  body.add(shared.black, box(0.14, 0.13, 0.13, 0.045, [0, 0.64, -0.08]), tube([[0.05, 0.72, 0.02], [0.11, 0.66, -0.08], [0.1, 0.56, -0.2]], 0.026));
  // Horn under the right cheek.
  body.add(shared.black, drum([R * 0.13, 0.625, 0.33], 0.046, 0.03));
  body.add(shared.alloy, ring([R * 0.147, 0.625, 0.33], 0.026, 0.004), ring([R * 0.147, 0.625, 0.33], 0.012, 0.004));

  // Exhaust on the right: rusty header, chrome joint, upswept silencer with heat shield.
  body.add(mats.bronze,
    tube([[R * 0.05, 0.71, 0.21], [R * 0.11, 0.66, 0.32], [R * 0.13, 0.5, 0.36], [R * 0.13, 0.32, 0.32], [R * 0.13, 0.24, 0.18], [R * 0.13, 0.235, -0.1]], 0.024, 64),
    rod([R * 0.122, 0.6, 0.345], [R * 0.13, 0.45, 0.355], 0.036, 0.034));
  body.add(shared.chrome, tube([[R * 0.13, 0.235, -0.09], [R * 0.15, 0.245, -0.25], [R * 0.19, 0.3, -0.37], [R * 0.195, 0.335, -0.43]], 0.028));
  const tip = new THREE.Vector3(R * 0.21, 0.545, -0.87);
  const root = new THREE.Vector3(R * 0.195, 0.335, -0.42);
  const along = (t) => root.clone().lerp(tip, t).toArray();
  body.add(mats.plastic, rod(along(0), along(0.62), 0.05, 0.072, 24));
  body.add(mats.steel, rod(along(0.6), along(0.9), 0.066, 0.066, 24));
  body.add(shared.alloy, rod(along(0.88), along(0.92), 0.07, 0.07, 24));
  body.add(shared.black, rod(along(0.92), along(1), 0.064, 0.05, 24), ball(along(1), [0.022, 0.022, 0.008]));

  // Frame, swingarm, pegs, chain on the left.
  for (const s of [L, R]) {
    body.add(shared.black,
      tube([head, [s * 0.08, 0.815, 0.2], [s * 0.11, 0.74, -0.12], [s * 0.12, 0.735, -0.5], [s * 0.09, 0.79, -0.74]], 0.023),
      tube([head, [s * 0.05, 0.64, 0.36], [s * 0.1, 0.27, 0.24], [s * 0.11, 0.25, -0.12], [s * 0.11, 0.44, -0.24], [s * 0.11, 0.74, -0.18]], 0.022),
      rod([s * 0.11, 0.44, -0.23], [s * 0.115, 0.73, -0.46], 0.017),
      rod([s * 0.12, 0.42, -0.2], [s * 0.11, REAR_R, REAR_Z], 0.03, 0.022),
      rod([s * 0.1, 0.33, -0.08], [s * 0.21, 0.36, -0.07], 0.012),
      // Passenger pegs.
      rod([s * 0.11, 0.55, -0.4], [s * 0.22, 0.51, -0.42], 0.013));
    body.add(shared.rubber, box(0.07, 0.035, 0.045, 0.01, [s * 0.215, 0.36, -0.07]), box(0.075, 0.03, 0.04, 0.01, [s * 0.235, 0.51, -0.42]));
  }
  body.add(shared.engine, drum([L * 0.095, REAR_R, REAR_Z], 0.1, 0.012), drum([L * 0.1, 0.4, -0.16], 0.042, 0.016));
  for (const dy of [0.1, -0.1]) body.add(shared.engine, rod([L * 0.098, 0.4 + dy * 0.4, -0.16], [L * 0.095, REAR_R + dy, REAR_Z], 0.009));
  body.add(mats.gold, box(0.035, 0.09, 0.06, 0.015, [R * 0.105, REAR_R + 0.02, REAR_Z + 0.13]));

  // Crash guard with round sliders, and the lamp fitted on the right of it.
  for (const s of [L, R]) {
    body.add(shared.black,
      tube([[s * 0.09, 0.66, 0.34], [s * 0.23, 0.55, 0.36], [s * 0.24, 0.32, 0.33], [s * 0.2, 0.25, 0.22], [s * 0.11, 0.25, 0.1]], 0.017, 48),
      tube([[s * 0.11, 0.5, 0.2], [s * 0.21, 0.49, 0.3], [s * 0.235, 0.48, 0.36]], 0.016),
      drum([s * 0.275, 0.48, 0.36], 0.033, 0.075),
      drum([s * 0.265, 0.3, 0.32], 0.028, 0.05));
  }
  body.add(shared.black, box(0.09, 0.085, 0.05, 0.014, [R * 0.27, 0.6, 0.36]), rod([R * 0.24, 0.53, 0.36], [R * 0.27, 0.57, 0.36], 0.01));
  for (let i = 0; i < 5; i++) body.add(shared.black, box(0.096, 0.005, 0.066, 0.002, [R * 0.27, 0.566 + i * 0.017, 0.35]));
  body.add(shared.lens, box(0.07, 0.065, 0.008, 0.003, [R * 0.27, 0.6, 0.388]));

  // Coiled lock and the saree guard on the left.
  for (let i = 0; i < 3; i++) body.add(shared.black, ring([L * (0.165 + i * 0.012), 0.755 - i * 0.004, -0.64], 0.05, 0.008));
  body.add(shared.black, tube([[L * 0.15, 0.7, -0.42], [L * 0.2, 0.66, -0.66], [L * 0.2, 0.55, -0.9], [L * 0.2, 0.36, -0.97], [L * 0.2, 0.22, -0.8], [L * 0.17, 0.3, -0.35]], 0.009, 64));
  for (const y of [0.3, 0.44]) body.add(shared.black, rod([L * 0.2, y, -0.96], [L * 0.19, y + 0.04, -0.4], 0.006));

  // Side panels.
  const outline = new THREE.Shape([[-0.5, 0.74], [-0.09, 0.745], [-0.115, 0.6], [-0.19, 0.525], [-0.34, 0.55], [-0.5, 0.67]].map(([z, y]) => new THREE.Vector2(z, y)));
  for (const s of [L, R]) {
    const panel = new THREE.ExtrudeGeometry(outline, { depth: 0.022, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
    // The outline is drawn in (z, y); turn it to stand along the bike.
    panel.rotateY(-Math.PI / 2).translate(s * 0.122 + 0.011, 0, 0);
    body.add(mats.plastic, panel);
    for (const y of [0.585, 0.56]) body.add(shared.black, box(0.012, 0.011, 0.07, 0.004, [s * 0.146, y, -0.23]));
    for (const [z, y] of [[-0.46, 0.705], [-0.12, 0.71], [-0.19, 0.55]]) body.add(shared.engine, drum([s * 0.146, y, z], 0.011, 0.006, 12));
  }

  // ---- Front end ----
  // The owner's seat is lower than the other bikes', so bars and rider drop with it.
  const grip = [GRIPS.upright[0], GRIPS.upright[1] - SEAT_DROP, GRIPS.upright[2]];
  for (const s of [L, R]) {
    const top = new THREE.Vector3(s * 0.095, HEAD.y + 0.06, HEAD.z - 0.03);
    const bottom = new THREE.Vector3(s * 0.095, FRONT_R, FRONT_Z);
    const on = (t) => bottom.clone().lerp(top, t).toArray();
    fork.add(shared.chrome, rod(on(0.5), on(1), 0.021));
    fork.add(mats.plastic, rod(on(0), on(0.36), 0.033, 0.031));
    fork.add(shared.rubber, rod(on(0.35), on(0.6), 0.025));
    for (let i = 0; i < 10; i++) fork.add(shared.rubber, ring(on(0.36 + i * 0.026), 0.029, 0.008, [Math.PI / 2 - 0.46, 0, 0]));
    for (const t of [0.73, 0.98]) fork.add(mats.plastic, box(0.07, 0.048, 0.075, 0.015, on(t), [-0.464, 0, 0]));
    fork.add(shared.amber, box(0.016, 0.085, 0.022, 0.007, [s * 0.128, 0.445, 0.678], [-0.464, 0, 0]));
    fork.add(mats.plastic, box(0.04, 0.05, 0.04, 0.012, on(0.02)));

    // Bar, grip, lever, handguard and mirror.
    const g = [s * grip[0], grip[1], grip[2]];
    fork.add(shared.black, tube([[0, 1.03, 0.4], [s * 0.09, 1.055, 0.385], [s * 0.19, grip[1], grip[2] + 0.045], g], 0.015));
    fork.add(shared.rubber, rod([g[0] - s * 0.06, g[1], g[2] + 0.008], [g[0] + s * 0.055, g[1], g[2] - 0.008], 0.022));
    fork.add(shared.chrome, tube([[g[0] - s * 0.1, g[1], g[2] + 0.035], [g[0] - s * 0.03, g[1] - 0.008, g[2] + 0.07], [g[0] + s * 0.035, g[1] - 0.012, g[2] + 0.06]], 0.006));
    fork.add(mats.plastic, tube([[s * 0.19, grip[1] - 0.005, grip[2] + 0.09], [s * 0.33, grip[1], grip[2] + 0.11], [s * 0.425, grip[1] + 0.002, grip[2] + 0.06], [g[0] + s * 0.07, g[1], g[2] - 0.012]], 0.015));
    fork.add(mats.plastic, box(0.15, 0.085, 0.025, 0.012, [s * 0.29, grip[1] + 0.015, grip[2] + 0.115], [-0.25, s * 0.25, 0]));
    fork.add(shared.black, tube([[s * 0.2, grip[1], grip[2] + 0.045], [s * 0.235, grip[1] + 0.085, grip[2] + 0.035], [s * 0.33, grip[1] + 0.175, grip[2]]], 0.007));
    const mirror = [s * 0.365, grip[1] + 0.205, grip[2]];
    fork.add(mats.plastic, at(new THREE.CylinderGeometry(0.058, 0.052, 0.026, 36), mirror, [Math.PI / 2, 0, 0]));
    fork.add(mats.mirror, at(new THREE.CircleGeometry(0.051, 36), [mirror[0], mirror[1], mirror[2] - 0.0135], [0, Math.PI, 0]));
    // Indicators and brake cables.
    fork.add(shared.black, rod([s * 0.095, 0.88, 0.485], [s * 0.19, 0.875, 0.5], 0.008));
    fork.add(shared.amber, ball([s * 0.2, 0.875, 0.5], [0.022, 0.02, 0.032]));
    fork.add(shared.black, tube([[s * 0.2, grip[1], grip[2] + 0.04], [s * 0.15, 0.98, 0.55], [s * 0.1, 0.8, 0.54], [s * 0.1, 0.55, 0.68]], 0.005, 48));
  }
  fork.add(mats.plastic, box(0.26, 0.035, 0.075, 0.014, [0, 1.02, 0.402], [-0.464, 0, 0]), box(0.04, 0.05, 0.05, 0.012, [0, 1.055, 0.39]));

  // Squared black headlamp shroud with a wire grille, and the round speedometer above it.
  fork.add(mats.plastic, box(0.21, 0.2, 0.135, 0.055, [0, 0.925, 0.532]));
  fork.add(shared.black, ring([0, 0.92, 0.605], 0.072, 0.01, [0, 0, 0]));
  fork.add(shared.lens, ball([0, 0.92, 0.6], [0.066, 0.066, 0.022]));
  for (let i = -3; i <= 3; i++) {
    const h = Math.sqrt(0.09 ** 2 - (i * 0.025) ** 2);
    fork.add(shared.black, rod([i * 0.025, 0.92 - h, 0.632], [i * 0.025, 0.92 + h, 0.632], 0.0028));
  }
  for (const y of [-0.045, 0.045]) fork.add(shared.black, rod([-0.08, 0.92 + y, 0.632], [0.08, 0.92 + y, 0.632], 0.0028));
  fork.add(shared.black, ring([0, 0.92, 0.632], 0.09, 0.006, [0, 0, 0]));
  fork.add(mats.plastic, at(new THREE.CylinderGeometry(0.058, 0.052, 0.055, 32), [0, 1.06, 0.485], [-0.75, 0, 0]));
  fork.add(shared.chrome, at(new THREE.TorusGeometry(0.05, 0.005, 8, 40), [0, 1.08, 0.466], [Math.PI / 2 - 0.75, 0, 0]));
  fork.add(shared.smoke, at(new THREE.CircleGeometry(0.047, 32), [0, 1.0802, 0.4658], [-Math.PI / 2 - 0.75, 0, 0]));
  fork.add(mats.plate, box(0.14, 0.06, 0.008, 0.003, [0, 0.79, 0.6], [-0.12, 0, 0]));

  // Black mudguard that hugs the front tyre, and the disc on the left.
  fork.add(mats.plastic, guard(frontAxle, FRONT_R + 0.04, 0.3, 2.55, 0.175, 0.07));
  fork.add(mats.gold, box(0.045, 0.085, 0.07, 0.018, [L * 0.075, FRONT_R + 0.085, FRONT_Z - 0.1], [-0.5, 0, 0]));

  const bodyGroup = body.build('Body');
  mats.red.map ??= tankArt();
  const tank = new THREE.Mesh(tankGeometry(), mats.red);
  tank.castShadow = tank.receiveShadow = true;
  bodyGroup.add(tank);
  const art = panelArt();
  sticker(bodyGroup, art, L, [0.1465, 0.662, -0.29], 0.34, 0.149);
  sticker(bodyGroup, art, R, [-0.1465, 0.662, -0.29], 0.34, 0.149);
  sticker(bodyGroup, logoArt(), R, [-0.1465, 0.41, -0.02], 0.1, 0.1);

  const style = { knobby: true, pinstripe: mats.stripe };
  const front = wheel(FRONT_R, 'spoke', 0.1, L, style).build('Wheel_Front');
  const rear = wheel(REAR_R, 'spoke', 0.135, R, style).build('Wheel_Rear');
  return mountSteering(bodyGroup, fork, front, rear, frontAxle, rearAxle);
}
