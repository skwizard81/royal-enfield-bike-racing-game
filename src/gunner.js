import * as THREE from 'three';

const V = (p) => new THREE.Vector3(...p);
const metal = new THREE.MeshStandardMaterial({ color: 0x1b1d21, metalness: 0.85, roughness: 0.35 });
const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.55 });

function part(group, geometry, material, x, y, z, tilt = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.x = tilt;
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

/** A rifle pointing along +Z, with the trigger hand at the origin. */
export function createRifle() {
  const rifle = new THREE.Group();
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const tube = (r, length) => new THREE.CylinderGeometry(r, r, length, 10).rotateX(Math.PI / 2);
  part(rifle, box(0.05, 0.085, 0.28), metal, 0, 0.035, 0.06);
  part(rifle, box(0.052, 0.058, 0.22), wood, 0, 0.03, 0.31);
  part(rifle, tube(0.015, 0.24), metal, 0, 0.042, 0.53);
  part(rifle, box(0.012, 0.045, 0.012), metal, 0, 0.075, 0.62);
  part(rifle, box(0.048, 0.085, 0.2), wood, 0, 0.012, -0.175, -0.16);
  part(rifle, box(0.052, 0.12, 0.03), metal, 0, -0.008, -0.28, -0.16);
  part(rifle, box(0.032, 0.095, 0.045), metal, 0, -0.035, -0.015, 0.3);
  part(rifle, box(0.034, 0.14, 0.062), metal, 0, -0.065, 0.12, -0.28);
  part(rifle, tube(0.022, 0.15), metal, 0, 0.11, 0.07);
  for (const z of [0.02, 0.12]) part(rifle, box(0.016, 0.03, 0.016), metal, 0, 0.085, z);
  return rifle;
}

/** The right arm held out with the rifle, pivoting at the shoulder. */
export function createAimingArm(shoulder, suit, glove) {
  const arm = new THREE.Group();
  arm.position.fromArray(shoulder);
  const limb = (a, b, r, material) => {
    const dir = V(b).sub(V(a));
    const mesh = part(arm, new THREE.CapsuleGeometry(r, dir.length(), 4, 8), material, ...V(a).addScaledVector(dir, 0.5).toArray());
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  };
  // The bike faces +Z, so outward from the right shoulder is -X.
  limb([0, 0, 0], [-0.08, -0.08, 0.22], 0.056, suit);
  limb([-0.08, -0.08, 0.22], [-0.07, -0.02, 0.45], 0.042, suit);
  limb([-0.07, -0.02, 0.45], [-0.065, -0.005, 0.5], 0.036, glove);
  const rifle = createRifle();
  rifle.position.set(-0.065, 0.01, 0.51);
  arm.add(rifle);

  const flash = new THREE.Mesh(
    new THREE.ConeGeometry(0.075, 0.3, 8).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.5, 1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  flash.position.set(0, 0.042, 0.81);
  rifle.add(flash);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.042, 0.67);
  rifle.add(muzzle);
  arm.visible = false;
  return { arm, flash, muzzle };
}
