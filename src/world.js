import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MOBILE } from './device.js';
import { HALF_WIDTH } from './track.js';
import { canvasTexture, loft, rand } from './util.js';

const AREA = { x0: -760, x1: 360, z0: -850, z1: 920 };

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

const std = (color, roughness = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

const place = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
    new THREE.Vector3(sx, sy, sz),
  );

/** Instances one mesh at every transform, split into blocks so off-screen ones are not drawn. */
function scatter(scene, geometry, material, transforms, shadows = true) {
  const cells = new Map();
  for (const t of transforms) {
    const key = `${Math.floor(t.elements[12] / 220)},${Math.floor(t.elements[14] / 220)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(t);
  }
  for (const list of cells.values()) {
    const inst = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((t, i) => inst.setMatrixAt(i, t));
    inst.castShadow = shadows && !MOBILE;
    inst.receiveShadow = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  }
}

/** Ground height anywhere: level with the trail beside it, rising into hills further off. */
function terrain(track) {
  const CELL = 40;
  const buckets = new Map();
  for (let i = 0; i < track.pts.length; i += 2) {
    const p = track.pts[i];
    const key = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push({ x: p.x, z: p.z, s: (i / track.pts.length) * track.length });
  }
  /** Distance to the trail and the trail position there, searched only nearby. */
  function nearest(x, z) {
    let dist = 130;
    let s = 0;
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let i = -3; i <= 3; i++) {
      for (let j = -3; j <= 3; j++) {
        for (const p of buckets.get(`${cx + i},${cz + j}`) ?? []) {
          const d = Math.hypot(p.x - x, p.z - z);
          if (d < dist) [dist, s] = [d, p.s];
        }
      }
    }
    return { dist, s };
  }
  function at(x, z) {
    const { dist, s } = nearest(x, z);
    const near = dist < 120 ? Math.min(track.height(s - 7), track.height(s), track.height(s + 7)) - 0.45 : 0;
    const t = THREE.MathUtils.smoothstep(dist, HALF_WIDTH + 6, 75);
    const hill = 7 + 6 * Math.sin(x * 0.031) * Math.cos(z * 0.027) + 4 * Math.sin((x - z) * 0.013) + 1.5 * Math.sin((x + z) * 0.09);
    return { y: near * (1 - t) + hill * t, dist };
  }
  return at;
}

function ground(scene, loader, at) {
  const cell = MOBILE ? 7 : 4;
  const w = AREA.x1 - AREA.x0;
  const h = AREA.z1 - AREA.z0;
  const geo = new THREE.PlaneGeometry(w, h, Math.round(w / cell), Math.round(h / cell)).rotateX(-Math.PI / 2);
  geo.translate((AREA.x0 + AREA.x1) / 2, 0, (AREA.z0 + AREA.z1) / 2);
  const p = geo.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const dirt = new THREE.Color(0x9a7152);
  const grass = new THREE.Color(0x68743a);
  const dry = new THREE.Color(0xa08a4c);
  const rock = new THREE.Color(0x776b62);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const { y, dist } = at(x, z);
    p.setY(i, y);
    const patch = 0.5 + 0.5 * Math.sin(x * 0.07 + Math.sin(z * 0.05) * 3) * Math.sin(z * 0.061);
    c.copy(grass).lerp(dry, patch).lerp(rock, THREE.MathUtils.smoothstep(y, 10, 18));
    c.lerp(dirt, 1 - THREE.MathUtils.smoothstep(dist, HALF_WIDTH + 3, HALF_WIDTH + 14));
    c.toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, pbr(loader, 'sand', w / 9, h / 9, { vertexColors: true }));
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function trail(scene, track, loader) {
  const dirt = pbr(loader, 'sand', 1, 1, { color: 0x8d5f41, roughness: 1, side: THREE.DoubleSide });
  scene.add(track.ribbon(-HALF_WIDTH - 0.6, HALF_WIDTH + 0.6, 0.03, dirt, 5));
  // Banks that drop from the trail into the ground beside it.
  for (const side of [-1, 1]) {
    const bank = track.ribbon(side * (HALF_WIDTH + 0.6), side * (HALF_WIDTH + 4), 0.03, dirt, 5);
    const p = bank.geometry.attributes.position;
    for (let i = 1; i < p.count; i += 2) p.setY(i, p.getY(i) - 1.1);
    bank.geometry.computeVertexNormals();
    scene.add(bank);
  }
  // Wheel ruts worn into the dirt.
  const rut = std(0x3c2619, 1, { transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const d of [-3.6, -1.9, 1.7, 3.4]) scene.add(track.ribbon(d, d + 0.5, 0.045, rut));
}

/** A tilted mark that sits on the trail at `s`, `d`. */
function standing(track, s, d, object, lift = 0) {
  const f = track.at(s, d);
  object.position.copy(f.pos);
  object.position.y += lift;
  object.rotation.y = Math.atan2(f.tan.x, f.tan.z);
  object.traverse((o) => o.isMesh && ((o.castShadow = true), (o.receiveShadow = true)));
  return object;
}

function obstacles(scene, track) {
  const wood = std(0x6b4526);
  const cut = std(0xc79a62);
  const stone = std(0x8d847b, 0.85, { flatShading: true });
  const mud = std(0x24140c, 0.15, { metalness: 0.3, transparent: true, opacity: 0.93, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
  const plank = std(0x8a6236, 0.8, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
  const packed = std(0x6d452c, 0.95, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 });
  const red = std(0xd0342c, 0.6);
  const white = std(0xeeeae0, 0.6);
  const flag = (s, d, color) => {
    const marker = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6).translate(0, 0.75, 0), white);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.38, 0.04).translate(0.3, 1.3, 0), color);
    marker.add(pole, cloth);
    scene.add(standing(track, s, d, marker));
  };

  for (const o of track.obstacles) {
    if (o.type === 'ramp') {
      // Boards up the face of the jump, with a flag either side of the lip.
      scene.add(track.ribbon(-HALF_WIDTH + 0.4, HALF_WIDTH - 0.4, 0.065, packed, 4, o.s + 1, o.s + 11.4));
      scene.add(track.ribbon(-HALF_WIDTH + 0.4, HALF_WIDTH - 0.4, 0.08, plank, 8, o.s + 11.4, o.s + 12.2));
      for (const side of [-1, 1]) flag(o.s + 12, side * (HALF_WIDTH + 0.2), red);
    } else if (o.type === 'log') {
      const log = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, o.w, 12).rotateZ(Math.PI / 2), wood);
      log.add(body);
      for (const side of [-1, 1]) log.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 12).rotateZ(Math.PI / 2).translate((side * o.w) / 2, 0, 0), cut));
      scene.add(standing(track, o.s, o.d, log, 0.34));
      for (const side of [-1, 1]) flag(o.s, o.d + side * (o.w / 2 + 0.2), red);
    } else if (o.type === 'rock') {
      const boulder = new THREE.Group();
      for (const [x, y, z, r] of [[0, 0.45, 0, 0.85], [0.7, 0.2, 0.4, 0.45], [-0.65, 0.18, -0.3, 0.4]]) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), stone);
        rock.position.set(x, y, z);
        rock.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
        boulder.add(rock);
      }
      scene.add(standing(track, o.s, o.d, boulder));
      flag(o.s - 1.4, o.d, red);
    } else {
      scene.add(track.ribbon(o.d - o.w / 2, o.d + o.w / 2, 0.055, mud, 8, o.s, o.s + o.len));
      for (const side of [-1, 1]) flag(o.s, o.d + (side * o.w) / 2, white);
    }
  }
}

/** Three cards crossed around the trunk, showing one painting of the crown. */
function crown(width, height, base, paint) {
  const texture = canvasTexture(256, 384, paint);
  const card = new THREE.PlaneGeometry(width, height).translate(0, base + height / 2, 0);
  const geometry = mergeGeometries([0, 1, 2].map((i) => card.clone().rotateY((i * Math.PI) / 3)));
  // Lit from above, so no card turns black when seen against the sun.
  const normals = geometry.attributes.normal;
  for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
  const material = std(0xffffff, 0.95, { map: texture, alphaTest: 0.45, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.12 });
  return [geometry, material];
}

/** Short strokes of needles or leaves. */
function leaves(g, x, y, spread, count, hue, size) {
  for (let i = 0; i < count; i++) {
    g.strokeStyle = `hsl(${rand(hue - 14, hue + 14)},${rand(30, 55)}%,${rand(14, 36)}%)`;
    g.lineWidth = rand(2, 3.5);
    const px = x + rand(-spread, spread);
    const py = y + rand(-spread, spread) * 0.45;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px + rand(-size, size), py + rand(-size * 0.4, size));
    g.stroke();
  }
}

/** Pines and broad-leaved trees. */
function trees(scene, spots) {
  const trunk = new THREE.CylinderGeometry(0.14, 0.3, 3, 7).translate(0, 1.5, 0);
  const pine = crown(3.6, 6.6, 1, (g) => {
    for (let y = 30; y < 370; y += 15) {
      const half = 10 + (y / 370) * 112;
      for (let x = -half; x <= half; x += 16) leaves(g, 128 + x, y + Math.abs(x) * 0.18, 13, 26, 105, 11);
    }
  });
  const broad = crown(5, 5.4, 1.8, (g) => {
    for (let i = 0; i < 75; i++) {
      const a = rand(0, Math.PI * 2);
      const r = Math.sqrt(rand()) * 100;
      leaves(g, 128 + Math.cos(a) * r, 180 + Math.sin(a) * r * 1.55, 26, 45, 78, 9);
    }
  });
  const pines = spots.filter((_, i) => i % 3);
  const others = spots.filter((_, i) => !(i % 3));
  scatter(scene, trunk, std(0x4f3624), spots);
  scatter(scene, ...pine, pines);
  scatter(scene, ...broad, others);
}

/** Tufts of grass drawn on two crossed cards. */
function tufts(scene, spots) {
  const blades = canvasTexture(128, 128, (g) => {
    for (let i = 0; i < 70; i++) {
      const x = rand(20, 108);
      g.strokeStyle = `hsl(${rand(45, 85)},${rand(35, 55)}%,${rand(24, 46)}%)`;
      g.lineWidth = rand(2, 4);
      g.beginPath();
      g.moveTo(x, 128);
      g.quadraticCurveTo(x + rand(-12, 12), 70, x + rand(-28, 28), rand(10, 70));
      g.stroke();
    }
  });
  const card = new THREE.PlaneGeometry(1.1, 0.8).translate(0, 0.38, 0);
  const geo = mergeGeometries([card, card.clone().rotateY(Math.PI / 2)]);
  scatter(scene, geo, std(0xffffff, 1, { map: blades, alphaTest: 0.4, side: THREE.DoubleSide }), spots, false);
}

function mountains(scene) {
  const stone = std(0x6a5a6c, 1, { flatShading: true });
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + rand(-0.08, 0.08);
    const height = rand(90, 260);
    const geo = new THREE.ConeGeometry(rand(190, 330), height, 28, 10);
    const p = geo.attributes.position;
    // Uneven ridges. Matching points share a nudge, so the faces stay joined.
    for (let v = 0; v < p.count; v++) {
      const n = Math.sin(p.getX(v) * 0.031) * Math.cos(p.getZ(v) * 0.043) + 0.5 * Math.sin(p.getY(v) * 0.11 + p.getX(v) * 0.09);
      p.setX(v, p.getX(v) * (1 + n * 0.12));
      p.setZ(v, p.getZ(v) * (1 + n * 0.12));
    }
    geo.computeVertexNormals();
    const peak = new THREE.Mesh(geo, stone);
    peak.position.set(-200 + Math.cos(a) * 1500, height / 2 - 12, 20 + Math.sin(a) * 1500);
    scene.add(peak);
  }
}

/** A log cabin with a pitched roof. */
function cabin() {
  const wall = std(0x7a4f2e);
  const roof = std(0x8d3b2c, 0.8);
  const glow = std(0x2a2018, 0.4, { emissive: 0xffb866, emissiveIntensity: 0.9 });
  const home = new THREE.Group();
  home.add(new THREE.Mesh(new THREE.BoxGeometry(6, 3, 5).translate(0, 1.5, 0), wall));
  for (let y = 0.4; y < 3; y += 0.45) home.add(new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.09, 5.3).translate(0, y, 0), std(0x4a2f1c)));
  home.add(new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).scale(7.2, 2.4, 6.2).translate(0, 4.2, 0), roof));
  for (const x of [-1.8, 1.8]) home.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1, 0.1).translate(x, 1.7, 2.66), glow));
  home.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.12).translate(0, 1.05, 2.66), std(0x3d2616)));
  home.traverse((o) => o.isMesh && ((o.castShadow = !MOBILE), (o.receiveShadow = true)));
  return home;
}

export function buildWorld(scene, track, loader) {
  const at = terrain(track);
  ground(scene, loader, at);
  trail(scene, track, loader);
  obstacles(scene, track);
  mountains(scene);

  /** Random spots on the ground, at least `clear` meters off the trail and no more than `far`. */
  const spots = (count, clear, far, size) => {
    const list = [];
    for (let tries = 0; list.length < count && tries < count * 40; tries++) {
      // Picked beside the trail, then checked against every other stretch of it.
      const f = track.at(rand(0, track.length), (rand() < 0.5 ? -1 : 1) * rand(clear, far));
      const { x, z } = f.pos;
      const { y, dist } = at(x, z);
      if (dist < clear - 1) continue;
      list.push(place(x, y - 0.15, z, rand(0, 6.3), rand(...size)));
    }
    return list;
  };
  trees(scene, spots(MOBILE ? 420 : 1300, HALF_WIDTH + 7, 110, [0.8, 1.7]));
  tufts(scene, spots(MOBILE ? 900 : 4200, HALF_WIDTH + 1.6, 28, [0.6, 1.5]));
  const pebble = new THREE.DodecahedronGeometry(0.6, 0);
  scatter(scene, pebble, std(0x80756a, 0.9, { flatShading: true }), spots(MOBILE ? 200 : 700, HALF_WIDTH + 2, 40, [0.3, 2]));

  for (const spot of spots(14, HALF_WIDTH + 13, 26, [0.9, 1.2])) {
    const home = cabin();
    spot.decompose(home.position, home.quaternion, home.scale);
    scene.add(home);
  }

  // Wooden fence on the outside of bends, where the wall stops a rider.
  const posts = [];
  const rails = [];
  for (let s = 0; s < track.length; s += 2.4) {
    const bend = track.at(s).curv;
    if (Math.abs(bend) < 0.007) continue;
    const f = track.at(s, -Math.sign(bend) * (HALF_WIDTH + 1.3));
    const yaw = Math.atan2(f.tan.x, f.tan.z);
    posts.push(place(f.pos.x, f.pos.y, f.pos.z, yaw));
    for (const y of [0.45, 0.85]) rails.push(place(f.pos.x, f.pos.y + y, f.pos.z, yaw));
  }
  const timber = std(0x8a6440);
  scatter(scene, new THREE.BoxGeometry(0.18, 1.2, 0.18).translate(0, 0.5, 0), timber, posts);
  scatter(scene, new THREE.BoxGeometry(0.08, 0.14, 2.5), timber, rails);

  // Start gantry and checkered line.
  const checker = canvasTexture(224, 32, (g) => {
    for (let x = 0; x < 14; x++) for (let y = 0; y < 2; y++) {
      g.fillStyle = (x + y) % 2 ? '#111' : '#eee';
      g.fillRect(x * 16, y * 16, 16, 16);
    }
  });
  const gate = new THREE.Group();
  const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF_WIDTH * 2, 2), new THREE.MeshStandardMaterial({ map: checker, polygonOffset: true, polygonOffsetFactor: -4 }));
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.06;
  const timberDark = std(0x4d331f);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 7.4, 10), timberDark);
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
    g.fillText('ROYAL ENFIELD OFF-ROAD', 512, 82, 980);
  });
  const face = new THREE.MeshBasicMaterial({ map: banner });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(HALF_WIDTH * 2 + 2.5, 1.6, 0.4), [timberDark, timberDark, timberDark, timberDark, face, face]);
  sign.position.y = 6.4;
  gate.add(line, sign);
  const start = track.at(0);
  gate.position.copy(start.pos);
  gate.rotation.y = Math.atan2(start.tan.x, start.tan.z);
  scene.add(gate);

  return { update() {}, heightAt: (x, z) => at(x, z).y };
}
