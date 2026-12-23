import * as THREE from 'three';

// Fixed seed so the city looks the same on every run.
let seed = 7;
export const rand = (a = 0, b = 1) => {
  seed = (seed * 16807) % 2147483647;
  return a + (seed / 2147483647) * (b - a);
};

export const clamp = THREE.MathUtils.clamp;
export const damp = THREE.MathUtils.damp;

export function canvasTexture(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Tube through `points` whose elliptical cross-section follows `radii` ([rx, ry] per point). */
export function loft(points, radii, segments = 24, sides = 18) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const pos = [];
  const idx = [];
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const ref = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const c = curve.getPoint(t);
    curve.getTangent(t, tan);
    side.copy(ref).addScaledVector(tan, -ref.dot(tan)).normalize();
    up.crossVectors(tan, side);
    const f = t * (radii.length - 1);
    const k = Math.min(Math.floor(f), radii.length - 2);
    const a = radii[k];
    const b = radii[k + 1];
    const rx = a[0] + (b[0] - a[0]) * (f - k);
    const ry = a[1] + (b[1] - a[1]) * (f - k);
    for (let j = 0; j <= sides; j++) {
      const q = (j / sides) * Math.PI * 2;
      pos.push(
        c.x + side.x * Math.cos(q) * rx + up.x * Math.sin(q) * ry,
        c.y + side.y * Math.cos(q) * rx + up.y * Math.sin(q) * ry,
        c.z + side.z * Math.cos(q) * rx + up.z * Math.sin(q) * ry,
      );
    }
  }
  const row = sides + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * row + j;
      idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
