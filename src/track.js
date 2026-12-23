import * as THREE from 'three';
import { createCourse } from './course.js';

export const HALF_WIDTH = 7;

// Loop seen from above (x, z). The ocean lies at +x, so the first leg is the beach straight.
const CONTROL = [
  [0, -420], [0, -200], [10, 100], [0, 400], [-40, 540], [-140, 590], [-250, 540], [-270, 430],
  [-200, 330], [-220, 220], [-340, 160], [-420, 40], [-380, -90], [-270, -120], [-250, -240],
  [-330, -360], [-310, -480], [-200, -570], [-70, -550],
];

export function createTrack() {
  const curve = new THREE.CatmullRomCurve3(CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  curve.arcLengthDivisions = 4000;
  const length = curve.getLength();
  const count = Math.round(length / 2);
  const step = length / count;
  const pts = [];
  const tans = [];
  for (let i = 0; i < count; i++) {
    pts.push(curve.getPointAt(i / count));
    tans.push(curve.getTangentAt(i / count).setY(0).normalize());
  }
  // Positive curvature means the road bends right.
  const raw = tans.map((t, i) => {
    const n = tans[(i + 1) % count];
    return (-t.z * (n.x - t.x) + t.x * (n.z - t.z)) / step;
  });
  const curv = raw.map((_, i) => {
    let sum = 0;
    for (let k = -5; k <= 5; k++) sum += raw[(i + k + count) % count];
    return sum / 11;
  });

  const wrap = (s) => ((s % length) + length) % length;
  const out = { pos: new THREE.Vector3(), tan: new THREE.Vector3(), right: new THREE.Vector3(), curv: 0 };

  const course = createCourse(length, (s) => curv[Math.floor(wrap(s) / step) % count]);

  /** Position and frame at distance `s`, `d` meters right of the center line. Reuses one object. */
  function at(s, d = 0) {
    const f = wrap(s) / step;
    const i = Math.floor(f) % count;
    const j = (i + 1) % count;
    const a = f - Math.floor(f);
    out.tan.lerpVectors(tans[i], tans[j], a).normalize();
    out.right.set(-out.tan.z, 0, out.tan.x);
    out.pos.lerpVectors(pts[i], pts[j], a).addScaledVector(out.right, d);
    out.pos.y = course.height(s);
    out.curv = curv[i] + (curv[j] - curv[i]) * a;
    return out;
  }

  function distanceTo(x, z) {
    let best = Infinity;
    for (let i = 0; i < count; i += 2) best = Math.min(best, (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2);
    return Math.sqrt(best);
  }

  /** Strip that follows the trail's hills between lateral offsets `d0` and `d1`, `y` above them. */
  function ribbon(d0, d1, y, material, uvScale = 8, from = 0, to = length) {
    const pos = [];
    const uv = [];
    const idx = [];
    const n = Math.max(2, Math.ceil((to - from) / (step / 2)));
    for (let i = 0; i <= n; i++) {
      const s = from + ((to - from) * i) / n;
      for (const d of [d0, d1]) {
        const p = at(s, d).pos;
        pos.push(p.x, p.y + y, p.z);
        uv.push(d / uvScale, s / uvScale);
      }
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  return { length, at, ribbon, distanceTo, wrap, pts, ...course };
}
