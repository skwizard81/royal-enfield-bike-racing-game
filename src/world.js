import * as THREE from 'three';
import { MOBILE } from './device.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF_WIDTH } from './track.js';
import { canvasTexture, loft, rand } from './util.js';

const LAND_EDGE = 24;
const SEA_LEVEL = -0.8;

function pbr(loader, name, repeatX, repeatY, extra = {}) {
  const load = (kind, srgb) => {
    const t = loader.load(`${import.meta.env.BASE_URL}assets/tex/${name}_${kind}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = 16;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return new THREE.MeshStandardMaterial({ map: load('diff', true), normalMap: load('nor'), roughnessMap: load('rough'), ...extra });
}

/** Instances every mesh of `object` at each of the given transforms. */
function scatter(scene, object, transforms, shadows = true) {
  object.updateMatrixWorld(true);
  const m = new THREE.Matrix4();
  object.traverse((o) => {
    if (!o.isMesh) return;
    const inst = new THREE.InstancedMesh(o.geometry, o.material, transforms.length);
    transforms.forEach((t, i) => inst.setMatrixAt(i, m.multiplyMatrices(t, o.matrixWorld)));
    inst.castShadow = shadows;
    inst.receiveShadow = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  });
}

// Split into sections so the renderer can skip the ones off screen.
function scatterChunks(scene, object, transforms, shadows) {
  const cells = new Map();
  for (const t of transforms) {
    const key = `${Math.floor(t.elements[12] / 220)},${Math.floor(t.elements[14] / 220)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(t);
  }
  for (const list of cells.values()) scatter(scene, object, list, shadows);
}

const place = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
    new THREE.Vector3(sx, sy, sz),
  );

function palmTree() {
  const trunkTex = canvasTexture(64, 256, (g) => {
    g.fillStyle = '#6b5038';
    g.fillRect(0, 0, 64, 256);
    for (let y = 0; y < 256; y += 9) {
      g.fillStyle = `rgba(30,18,8,${rand(0.3, 0.6)})`;
      g.fillRect(0, y, 64, rand(2, 4));
    }
  });
  const trunkGeo = loft([[0, 0, 0], [0.15, 3, 0], [0.55, 6, 0], [1.1, 8.6, 0]], [[0.27, 0.27], [0.17, 0.17], [0.14, 0.14], [0.13, 0.13]], 14, 10);
  const uv = [];
  for (let i = 0; i <= 14; i++) for (let j = 0; j <= 10; j++) uv.push(j / 10, i / 14);
  trunkGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));

  const leafTex = canvasTexture(512, 128, (g) => {
    g.strokeStyle = '#4d5c24';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(0, 64);
    g.lineTo(505, 64);
    g.stroke();
    for (let x = 14; x < 500; x += 9) {
      const reach = 62 * Math.sin((x / 520) * Math.PI) ** 0.5;
      for (const s of [-1, 1]) {
        g.strokeStyle = `hsl(${rand(72, 100)},${rand(40, 60)}%,${rand(17, 30)}%)`;
        g.lineWidth = rand(3, 6);
        g.beginPath();
        g.moveTo(x, 64);
        g.quadraticCurveTo(x + 22, 64 + s * reach * 0.6, x + rand(34, 52), 64 + s * reach);
        g.stroke();
      }
    }
  });
  const fronds = [];
  for (let i = 0; i < 11; i++) {
    const g = new THREE.PlaneGeometry(4.2, 1.3, 10, 2);
    g.translate(2.1, 0, 0);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    const rise = rand(0.6, 2.2);
    for (let v = 0; v < p.count; v++) {
      const t = p.getX(v) / 4.2;
      p.setY(v, rise * t - 2.4 * t * t - Math.abs(p.getZ(v)) * 0.35);
    }
    g.rotateY((i / 11) * Math.PI * 2 + rand(-0.2, 0.2));
    g.translate(1.1, 8.6, 0);
    fronds.push(g);
  }
  const crown = mergeGeometries(fronds);
  crown.computeVertexNormals();

  const tree = new THREE.Group();
  tree.add(
    new THREE.Mesh(trunkGeo, new THREE.MeshStandardMaterial({ map: trunkTex, roughness: 0.95 })),
    new THREE.Mesh(crown, new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7 })),
  );
  return tree;
}

/** Few-face stand-ins for the downloaded lamp and rocks, which are far too detailed for a phone. */
function simpleLamp() {
  const metal = new THREE.MeshStandardMaterial({ color: 0x1c1d22, metalness: 0.7, roughness: 0.45 });
  const lamp = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 3.3, 6).translate(0, 1.65, 0), metal);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 6).translate(0, 3.54, 0), metal);
  lamp.add(post, cap);
  return lamp;
}

function simpleRocks() {
  const stone = new THREE.MeshStandardMaterial({ color: 0x4d4641, roughness: 0.95, flatShading: true });
  const rocks = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(1.2, 3), 0), stone);
    rock.position.set(rand(-9, 9), rand(0, 0.8), rand(-4, 4));
    rock.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    rocks.add(rock);
  }
  return rocks;
}

/** Wall texture plus a matching glow map for the windows that are lit. */
function facade(wall, litChance) {
  const cells = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 6; x++) cells.push({ x: x * 85 + 12, y: y * 64 + 12, lit: rand() < litChance, hue: rand(24, 48) });
  const color = canvasTexture(512, 512, (g) => {
    g.fillStyle = wall;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2500; i++) {
      g.fillStyle = `rgba(0,0,0,${rand(0.02, 0.08)})`;
      g.fillRect(rand(0, 512), rand(0, 512), rand(1, 4), rand(1, 14));
    }
    for (const c of cells) {
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(c.x - 4, c.y - 4, 69, 48);
      g.fillStyle = '#1b2230';
      g.fillRect(c.x, c.y, 61, 40);
      g.fillStyle = 'rgba(210,190,170,0.22)';
      g.fillRect(c.x + 2, c.y + 2, rand(6, 20), 36);
      g.fillStyle = 'rgba(255,190,150,0.18)';
      g.fillRect(c.x, c.y, 61, 14);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(c.x - 8, c.y + 46, 77, 6);
      g.fillStyle = '#cfc6ba';
      g.fillRect(c.x + 29, c.y, 3, 40);
      g.fillRect(c.x, c.y + 13, 61, 2);
    }
  }, { repeat: true });
  const glow = canvasTexture(512, 512, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 512, 512);
    for (const c of cells) {
      if (!c.lit) continue;
      g.fillStyle = `hsl(${c.hue},85%,${rand(38, 66)}%)`;
      g.fillRect(c.x + 2, c.y + 2, 57, 36);
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(c.x + rand(4, 44), c.y + 16, rand(6, 18), 22);
    }
  }, { repeat: true });
  return new THREE.MeshStandardMaterial({ map: color, color: 0x9a9298, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.72, metalness: 0.05 });
}

/** Box whose side UVs repeat per 18 m of wall, so windows keep a real size. */
function block(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const size = [[d, h], [d, h], [0, 0], [0, 0], [w, h], [w, h]];
  for (let face = 0; face < 6; face++) {
    for (let v = 0; v < 4; v++) {
      const i = face * 4 + v;
      uv.setXY(i, (uv.getX(i) * size[face][0]) / 18, (uv.getY(i) * size[face][1]) / 26);
    }
  }
  return g;
}

function buildCity(scene, track) {
  const materials = ['#c98f7e', '#d9c3a0', '#7ea3a8', '#b7a5c4', '#8d8f98', '#e0d8cc'].map((c) => facade(c, rand(0.25, 0.6)));
  const std = (color, roughness = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const roof = std(0x55504e, 0.9);
  const trim = std(0xe8dfd2, 0.6);
  const stone = std(0x8a7f76, 0.85);
  const rail = std(0x23252b, 0.45, { metalness: 0.7 });
  const glass = std(0x1d2a36, 0.12, { metalness: 0.6 });
  const shopLight = std(0x2a2018, 0.4, { emissive: 0xffb866, emissiveIntensity: 0.7 });
  const door = std(0x4a3226, 0.6);
  const tiles = std(0x9c4a34, 0.75);
  const tank = std(0x3b4248, 0.55, { metalness: 0.4 });
  const awnings = [0xb8342c, 0x1f6f66, 0xd89a2b, 0x2c4f86].map((c) => std(c, 0.65));
  const neon = [[5, 0.5, 2], [0.4, 3.5, 5], [5, 2, 0.4]].map((c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) }));
  const groups = new Map();
  // Merged per material and per city block, so blocks out of view are not drawn.
  let cell = '';
  const push = (mat, geo) => {
    if (!groups.has(cell)) groups.set(cell, new Map());
    const block = groups.get(cell);
    if (!block.has(mat)) block.set(mat, []);
    // Box, cylinder and roof shapes can only be merged when none of them is indexed.
    block.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
  };
  const at = (x, z) => (cell = `${Math.floor(x / 220)},${Math.floor(z / 220)}`);
  const pick = (list) => list[Math.floor(rand(0, list.length))];
  const FLOOR = 26 / 8; // One row of windows in the wall texture.

  /** A street building: shopfronts, floor ledges, window frames, balconies and a dressed roof. */
  function house(x, z, w, d, floors, ry) {
    at(x, z);
    const h = floors * FLOOR;
    const wall = pick(materials);
    const put = (m, geo) => push(m, geo.rotateY(ry).translate(x, 0, z));
    const cube = (m, sx, sy, sz, px, py, pz) => put(m, new THREE.BoxGeometry(sx, sy, sz).translate(px, py, pz));
    put(wall, block(w, h, d).translate(0, h / 2, 0));

    const awning = pick(awnings);
    const balconies = rand() < 0.65;
    // Each side is described along the wall (u), up (y) and out from it (o).
    for (const [width, out, angle] of [[w, d / 2, 0], [w, d / 2, Math.PI], [d, w / 2, Math.PI / 2], [d, w / 2, -Math.PI / 2]]) {
      const face = (m, sx, sy, so, u, y, o, tilt = 0) =>
        put(m, new THREE.BoxGeometry(sx, sy, so).rotateX(tilt).translate(u, y, out + o).rotateY(angle));
      // Ground floor: lit shop windows between stone pillars, a signboard and an awning.
      face(stone, width + 0.1, FLOOR, 0.12, 0, FLOOR / 2, 0.02);
      const bays = Math.max(2, Math.round(width / 4.5));
      const bay = width / bays;
      const doorBay = Math.floor(rand(0, bays));
      for (let i = 0; i < bays; i++) {
        const u = -width / 2 + bay * (i + 0.5);
        if (i === doorBay) face(door, 1.3, 2.4, 0.12, u, 1.2, 0.1);
        else face(rand() < 0.6 ? shopLight : glass, bay - 0.7, 2.1, 0.1, u, 1.3, 0.09);
        face(trim, 0.32, FLOOR, 0.3, u - bay / 2, FLOOR / 2, 0.12);
        if (!MOBILE && i !== doorBay) face(rail, 0.08, 2.1, 0.06, u, 1.3, 0.16);
      }
      face(trim, 0.32, FLOOR, 0.3, width / 2, FLOOR / 2, 0.12);
      face(awning, width * 0.94, 0.07, 1.25, 0, 2.68, 0.66, 0.34);
      face(rail, width * 0.6, 0.55, 0.1, 0, 3.05, 0.18);
      // Upper floors.
      for (let k = 1; k < floors; k++) face(trim, width + 0.24, 0.16, 0.24, 0, k * FLOOR + 0.02, 0.08);
      const columns = Math.floor((width - 2.4) / 3) + 1;
      for (let c = 0; c < columns; c++) {
        const u = -width / 2 + ((c * 85 + 42.5) / 512) * 18 + Math.floor(c / 6) * 18 * (1 - 510 / 512);
        if (u > width / 2 - 1.2) break;
        for (let k = 1; k < floors; k++) {
          const sill = k * FLOOR + 0.61;
          if (balconies && c % 2 === 0) {
            face(trim, 2.5, 0.14, 0.95, u, sill - 0.12, 0.45);
            face(rail, 2.5, 0.07, 0.07, u, sill + 0.9, 0.9);
            for (let p = -2; p <= 2; p++) face(rail, 0.05, 0.95, 0.05, u + p * 0.6, sill + 0.42, 0.9);
          } else if (!MOBILE) {
            face(trim, 2.35, 0.12, 0.3, u, sill - 0.05, 0.12);
            face(trim, 2.35, 0.14, 0.2, u, sill + 2.08, 0.08);
            for (const side of [-1.12, 1.12]) face(trim, 0.11, 2.05, 0.14, u + side, sill + 1.02, 0.05);
          }
          if (!MOBILE && rand() < 0.08) face(tank, 0.75, 0.5, 0.35, u + 0.5, sill - 0.45, 0.2);
        }
      }
    }

    // Cornice, then either a tiled hip roof or a flat roof with parapet and water tanks.
    cube(trim, w + 0.7, 0.35, d + 0.7, 0, h + 0.1, 0);
    if (floors <= 4 && rand() < 0.45) {
      put(tiles, new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).scale(w + 0.9, rand(2.4, 3.8), d + 0.9).translate(0, h + 1.8, 0));
      cube(stone, 0.8, 2.2, 0.8, w * 0.22, h + 2, d * 0.1);
    } else {
      for (const s of [-1, 1]) {
        cube(wall === roof ? roof : stone, w, 0.9, 0.25, 0, h + 0.7, s * (d / 2 - 0.12));
        cube(stone, 0.25, 0.9, d, s * (w / 2 - 0.12), h + 0.7, 0);
      }
      cube(roof, w - 0.4, 0.1, d - 0.4, 0, h + 0.3, 0);
      cube(wall, 3.2, 2.6, 3.2, -w * 0.2, h + 1.6, -d * 0.15);
      cube(roof, 3.5, 0.2, 3.5, -w * 0.2, h + 3, -d * 0.15);
      for (let i = 0; i < 2; i++) {
        put(tank, new THREE.CylinderGeometry(0.9, 0.9, 1.5, 10).translate(w * 0.15 + i * 2.2, h + 1.6, d * 0.2));
        cube(rail, 1.4, 0.6, 1.4, w * 0.15 + i * 2.2, h + 0.6, d * 0.2);
      }
    }
    if (rand() < 0.25) cube(pick(neon), w * 0.55, 0.16, 0.1, 0, 3.4, d / 2 + 0.28);
  }

  /** A tall building that steps back as it rises, with corner fins and a crown. */
  function tower(x, z, w, d, h, ry) {
    at(x, z);
    const wall = pick(materials);
    const put = (m, geo) => push(m, geo.rotateY(ry).translate(x, 0, z));
    let base = 0;
    for (const [scale, share] of [[1, 0.55], [0.76, 0.3], [0.52, 0.15]]) {
      const [tw, td, th] = [w * scale, d * scale, h * share];
      put(wall, block(tw, th, td).translate(0, base + th / 2, 0));
      put(trim, new THREE.BoxGeometry(tw + 0.9, 0.6, td + 0.9).translate(0, base + th, 0));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(stone, new THREE.BoxGeometry(0.9, th, 0.9).translate((sx * tw) / 2, base + th / 2, (sz * td) / 2));
      base += th;
    }
    put(rail, new THREE.CylinderGeometry(0.15, 0.5, h * 0.16, 6).translate(0, h + h * 0.08, 0));
  }

  const taken = [];
  for (let tries = 0; tries < 9000 && taken.length < (MOBILE ? 150 : 260); tries++) {
    const x = rand(-640, -24);
    const z = rand(-760, 780);
    const w = rand(14, 30);
    const d = rand(14, 30);
    const r = Math.hypot(w, d) / 2;
    const gap = track.distanceTo(x, z);
    if (gap < r + HALF_WIDTH + 9 || gap > 130) continue;
    if (taken.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + r)) continue;
    taken.push({ x, z, r });
    const ry = rand(-0.15, 0.15);
    if (gap < 60 || rand() < 0.5) house(x, z, w, d, Math.floor(rand(3, gap < 40 ? 7 : 9)), ry);
    else tower(x, z, w, d, rand(32, 70), ry);
  }
  // Far towers give the skyline depth behind the streets.
  for (let i = 0; i < 80; i++) tower(rand(-1300, -650), rand(-1100, 1100), rand(24, 46), rand(24, 46), rand(50, 190), rand(-0.3, 0.3));
  // Fine details are too small to throw shadows worth drawing twice.
  const solid = new Set([...materials, roof, tiles]);
  for (const block of groups.values()) {
    for (const [mat, geos] of block) {
      const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
      mesh.castShadow = solid.has(mat);
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
}

function ocean(scene) {
  // Sum of whole-number waves, so the normal map tiles without seams.
  const size = 256;
  const waves = Array.from({ length: 24 }, () => ({ kx: Math.round(rand(-9, 9)), ky: Math.round(rand(-9, 9)), p: rand(0, 7) }));
  const normal = canvasTexture(size, size, (g) => {
    const img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let dx = 0;
        let dy = 0;
        for (const w of waves) {
          const c = Math.cos(((w.kx * x + w.ky * y) / size) * Math.PI * 2 + w.p) / (Math.hypot(w.kx, w.ky) || 1);
          dx += c * w.kx;
          dy += c * w.ky;
        }
        const i = (y * size + x) * 4;
        img.data[i] = 128 + dx * 7;
        img.data[i + 1] = 128 + dy * 7;
        img.data[i + 2] = 255;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  }, { repeat: true, srgb: false });
  normal.repeat.set(220, 320);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(4000, 6000),
    new THREE.MeshStandardMaterial({ color: 0x0b3540, roughness: 0.12, metalness: 0.55, normalMap: normal, normalScale: new THREE.Vector2(0.45, 0.45) }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(2036, SEA_LEVEL, 0);
  scene.add(water);
  return normal;
}

export function buildWorld(scene, track, loader, models) {
  // Land, beach and sea.
  const ground = pbr(loader, 'pave', 400, 600, { color: 0x9a918a });
  const land = new THREE.Mesh(new THREE.PlaneGeometry(1600 + LAND_EDGE, 2400), ground);
  land.rotation.x = -Math.PI / 2;
  land.position.set((LAND_EDGE - 1600) / 2, -0.05, 0);
  land.receiveShadow = true;
  scene.add(land);

  const beachGeo = new THREE.PlaneGeometry(30, 2400, 6, 1);
  beachGeo.rotateX(-Math.PI / 2);
  const bp = beachGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const t = (bp.getX(i) + 15) / 30;
    bp.setY(i, -0.05 - 1.6 * t * t);
  }
  beachGeo.computeVertexNormals();
  const beach = new THREE.Mesh(beachGeo, pbr(loader, 'sand', 6, 480, { color: 0xf0d3ae }));
  beach.position.x = LAND_EDGE + 15;
  beach.receiveShadow = true;
  scene.add(beach);

  const waves = ocean(scene);

  // Road surface and markings.
  const road = pbr(loader, 'road', 1, 1, { color: 0x8d8990, roughness: 0.82, side: THREE.DoubleSide });
  scene.add(track.ribbon(-HALF_WIDTH, HALF_WIDTH, 0.01, road, 7));
  const paint = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const white = paint(0xd9d6cc);
  const yellow = paint(0xe2a52c);
  for (const s of [-1, 1]) {
    scene.add(track.ribbon(s * (HALF_WIDTH - 0.55), s * (HALF_WIDTH - 0.35), 0.022, white));
    scene.add(track.ribbon(s * 0.12, s * 0.24, 0.022, yellow));
    for (let at = 0; at < track.length - 3; at += 12) scene.add(track.ribbon(s * 3.4, s * 3.55, 0.022, white, 8, at, at + 4));
  }

  // Curbs on bends.
  const red = paint(0xb8322c);
  for (let at = 0; at < track.length - 4; at += 4) {
    const bend = track.at(at + 2).curv;
    if (Math.abs(bend) < 0.006) continue;
    const s = Math.sign(bend);
    scene.add(track.ribbon(s * HALF_WIDTH, s * (HALF_WIDTH + 1.1), 0.04, Math.floor(at / 4) % 2 ? red : white, 8, at, at + 4));
  }

  // Sidewalks.
  const walk = pbr(loader, 'pave', 1, 1, { color: 0xc4b7a8, side: THREE.DoubleSide });
  scene.add(track.ribbon(-HALF_WIDTH - 6, -HALF_WIDTH - 1.1, 0.0, walk, 3));
  scene.add(track.ribbon(HALF_WIDTH + 1.1, HALF_WIDTH + 6, 0.0, walk, 3));

  // Barriers on the outside of bends.
  const profile = new THREE.Shape(
    [[-0.3, 0], [0.3, 0], [0.3, 0.12], [0.13, 0.32], [0.09, 0.82], [-0.09, 0.82], [-0.13, 0.32], [-0.3, 0.12]]
      .map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const barrierGeo = new THREE.ExtrudeGeometry(profile, { depth: 1.54, bevelEnabled: false }).translate(0, 0, -0.77);
  const barrier = new THREE.Mesh(barrierGeo, pbr(loader, 'pave', 0.6, 0.6, { color: 0xd8d0c6 }));
  const barriers = [];
  for (let at = 0; at < track.length; at += 1.6) {
    const f = track.at(at);
    if (Math.abs(f.curv) < 0.008) continue;
    const s = -Math.sign(f.curv);
    const p = track.at(at, s * (HALF_WIDTH + 1.5));
    barriers.push(place(p.pos.x, 0, p.pos.z, Math.atan2(p.tan.x, p.tan.z)));
  }
  scatterChunks(scene, barrier, barriers, true);

  // Street lamps with glowing heads.
  const lamps = [];
  const bulbs = [];
  for (let at = 20, i = 0; at < track.length; at += 34, i++) {
    const side = i % 2 ? 1 : -1;
    const p = track.at(at, side * (HALF_WIDTH + 3.2));
    lamps.push(place(p.pos.x, 0, p.pos.z, Math.atan2(p.tan.x, p.tan.z), 1.5));
    bulbs.push(place(p.pos.x, 5.0, p.pos.z));
  }
  scatterChunks(scene, models.lamp ?? simpleLamp(), lamps, true);
  scatter(scene, new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5, 2) })), bulbs, false);

  // Palms line the road and dot the beach.
  const palms = [];
  const addPalm = (x, z) => {
    if (x < LAND_EDGE + 12 && track.distanceTo(x, z) > HALF_WIDTH + 3.5) {
      palms.push(place(x, -0.1, z, rand(0, 6.3), rand(0.8, 1.3)));
    }
  };
  for (let at = 0; at < track.length; at += 17) {
    for (const side of [-1, 1]) {
      const p = track.at(at + rand(-5, 5), side * (HALF_WIDTH + rand(4.8, 7)));
      if (rand() < 0.8) addPalm(p.pos.x, p.pos.z);
    }
  }
  for (let i = 0; i < 160; i++) addPalm(rand(LAND_EDGE - 6, LAND_EDGE + 12), rand(-800, 800));
  scatterChunks(scene, palmTree(), palms, true);

  const rocks = [];
  for (let z = -900; z < 900; z += 260) rocks.push(place(LAND_EDGE + 30, -0.9, z + rand(-30, 30), Math.PI / 2 + rand(-0.15, 0.15), 1, 1.3, 0.6));
  scatter(scene, models.rocks ?? simpleRocks(), rocks, false);

  buildCity(scene, track);

  // Start gantry and checkered line.
  const checker = canvasTexture(224, 32, (g) => {
    for (let x = 0; x < 14; x++) for (let y = 0; y < 2; y++) {
      g.fillStyle = (x + y) % 2 ? '#111' : '#eee';
      g.fillRect(x * 16, y * 16, 16, 16);
    }
  });
  const f = track.at(0);
  const gate = new THREE.Group();
  gate.position.copy(f.pos);
  gate.rotation.y = Math.atan2(f.tan.x, f.tan.z);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF_WIDTH * 2, 2), new THREE.MeshStandardMaterial({ map: checker, polygonOffset: true, polygonOffsetFactor: -4 }));
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.03;
  const metal = new THREE.MeshStandardMaterial({ color: 0x22242c, metalness: 0.8, roughness: 0.35 });
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), metal);
    post.position.set(s * (HALF_WIDTH + 1), 3.5, 0);
    post.castShadow = true;
    gate.add(post);
  }
  const banner = canvasTexture(1024, 112, (g) => {
    g.fillStyle = '#15121f';
    g.fillRect(0, 0, 1024, 112);
    g.font = 'italic 800 74px "Avenir Next Condensed", sans-serif';
    g.textAlign = 'center';
    g.fillStyle = '#ff7a59';
    g.fillText('ROYAL ENFIELD RACING', 512, 82, 980);
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(HALF_WIDTH * 2 + 2.5, 1.6, 0.4), [metal, metal, metal, metal,
    new THREE.MeshBasicMaterial({ map: banner }), new THREE.MeshBasicMaterial({ map: banner })]);
  sign.position.y = 6.4;
  gate.add(line, sign);
  scene.add(gate);

  return {
    update(t) {
      waves.offset.set((t * 0.012) % 1, (t * 0.019) % 1);
    },
  };
}
