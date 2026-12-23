import * as THREE from 'three';

const v = (p) => new THREE.Vector3(...p);

/** Distance to a capsule whose radius goes from `ra` at `a` to `rb` at `b`. */
export function limb(a, b, ra, rb) {
  const A = v(a);
  const ab = v(b).sub(A);
  const len2 = ab.lengthSq();
  return (x, y, z) => {
    const px = x - A.x;
    const py = y - A.y;
    const pz = z - A.z;
    const t = Math.min(1, Math.max(0, (px * ab.x + py * ab.y + pz * ab.z) / len2));
    return Math.hypot(px - ab.x * t, py - ab.y * t, pz - ab.z * t) - (ra + (rb - ra) * t);
  };
}

/** Ellipsoid at `c` with radii `r`, pitched forward by `tilt` radians. */
export function oval(c, r, tilt = 0) {
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  return (x, y, z) => {
    const px = x - c[0];
    const dy = y - c[1];
    const dz = z - c[2];
    const py = dy * cos + dz * sin;
    const pz = dz * cos - dy * sin;
    const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
    const k1 = Math.hypot(px / r[0] ** 2, py / r[1] ** 2, pz / r[2] ** 2);
    return k1 ? (k0 * (k0 - 1)) / k1 : -Math.min(...r);
  };
}

/** Joins shapes with a rounded seam, so separate parts read as one surface. */
export function blend(shapes, k) {
  return (x, y, z) => {
    let d = shapes[0](x, y, z);
    for (let i = 1; i < shapes.length; i++) {
      const e = shapes[i](x, y, z);
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  };
}

/** Turns a distance function into a smooth mesh (surface nets). */
export function sculpt(sdf, min, max, cell) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
  const [nx, ny, nz] = n;
  const grid = new Float32Array(nx * ny * nz);
  const BLOCK = 6;
  // Blocks far from the surface are filled without sampling every point.
  const reach = BLOCK * cell * 1.2;
  for (let bz = 0; bz < nz; bz += BLOCK) {
    for (let by = 0; by < ny; by += BLOCK) {
      for (let bx = 0; bx < nx; bx += BLOCK) {
        const mid = sdf(min[0] + (bx + BLOCK / 2) * cell, min[1] + (by + BLOCK / 2) * cell, min[2] + (bz + BLOCK / 2) * cell);
        for (let z = bz; z < Math.min(bz + BLOCK, nz); z++) {
          for (let y = by; y < Math.min(by + BLOCK, ny); y++) {
            for (let x = bx; x < Math.min(bx + BLOCK, nx); x++) {
              grid[x + nx * (y + ny * z)] = Math.abs(mid) > reach ? mid : sdf(min[0] + x * cell, min[1] + y * cell, min[2] + z * cell);
            }
          }
        }
      }
    }
  }

  const stride = [1, nx, nx * ny];
  const vertexAt = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const nor = [];
  const idx = [];
  const corner = (c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const e = cell * 0.5;

  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const base = x + nx * (y + ny * z);
        const d = [];
        for (let c = 0; c < 8; c++) d.push(grid[base + (c & 1) + ((c >> 1) & 1) * nx + ((c >> 2) & 1) * nx * ny]);
        const inside = d.filter((q) => q < 0).length;
        if (inside === 0 || inside === 8) continue;
        const sum = [0, 0, 0];
        let hits = 0;
        for (const [a, b] of edges) {
          if (d[a] < 0 === d[b] < 0) continue;
          const t = d[a] / (d[a] - d[b]);
          const ca = corner(a);
          const cb = corner(b);
          for (let i = 0; i < 3; i++) sum[i] += ca[i] + (cb[i] - ca[i]) * t;
          hits++;
        }
        const p = [x, y, z].map((q, i) => min[i] + (q + sum[i] / hits) * cell);
        vertexAt[base] = pos.length / 3;
        pos.push(...p);
        const g = new THREE.Vector3(
          sdf(p[0] + e, p[1], p[2]) - sdf(p[0] - e, p[1], p[2]),
          sdf(p[0], p[1] + e, p[2]) - sdf(p[0], p[1] - e, p[2]),
          sdf(p[0], p[1], p[2] + e) - sdf(p[0], p[1], p[2] - e),
        ).normalize();
        nor.push(g.x, g.y, g.z);
      }
    }
  }

  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const base = x + nx * (y + ny * z);
        for (let axis = 0; axis < 3; axis++) {
          const a = grid[base] < 0;
          if (a === grid[base + stride[axis]] < 0) continue;
          const u = stride[(axis + 1) % 3];
          const w = stride[(axis + 2) % 3];
          const q = [vertexAt[base - u - w], vertexAt[base - w], vertexAt[base], vertexAt[base - u]];
          if (!a) q.reverse();
          idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  return geo;
}
