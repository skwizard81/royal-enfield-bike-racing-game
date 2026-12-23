import * as THREE from 'three';

const V = (p) => new THREE.Vector3(...p);
export const water = new THREE.MeshStandardMaterial({ color: 0x2f9dff, roughness: 0.05, metalness: 0.3, emissive: 0x0b3f7a, emissiveIntensity: 0.6, transparent: true, opacity: 0.86 });
export const ballGeometry = new THREE.SphereGeometry(0.11, 16, 12);

/** The left arm raised to lob a water ball, pivoting at the shoulder. */
export function createThrowingArm(shoulder, suit, glove) {
  const arm = new THREE.Group();
  arm.position.fromArray(shoulder);
  const limb = (a, b, r, material) => {
    const dir = V(b).sub(V(a));
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, dir.length(), 4, 8), material);
    mesh.position.copy(V(a).addScaledVector(dir, 0.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    arm.add(mesh);
  };
  // The bike faces +Z, so outward from the left shoulder is +X.
  limb([0, 0, 0], [0.19, 0.05, 0.12], 0.056, suit);
  limb([0.19, 0.05, 0.12], [0.24, 0.27, 0.19], 0.042, suit);
  limb([0.24, 0.27, 0.19], [0.245, 0.33, 0.2], 0.036, glove);
  const ball = new THREE.Mesh(ballGeometry, water);
  ball.position.set(0.245, 0.45, 0.21);
  arm.add(ball);
  arm.visible = false;
  return { arm, ball };
}
