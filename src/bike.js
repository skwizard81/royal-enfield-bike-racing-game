import { SEAT_DROP } from './scram.js';
import * as THREE from 'three';
import { createEnfield, MODELS } from './enfield.js';
import { createRider } from './rider.js';
import { canvasTexture } from './util.js';

const WHEEL_RADIUS = 0.325;

const blobShadow = canvasTexture(128, 256, (g) => {
  g.scale(1, 2);
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(0,0,0,0.75)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
});

/** Builds one bike of the given Enfield model with its rider. */
export function createBike(key, look) {
  const root = new THREE.Group();
  const lean = new THREE.Group();
  const spec = MODELS[key];
  const model = createEnfield(key, look);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = !o.material.transparent;
    o.receiveShadow = true;
  });

  const rider = createRider(look.suit, look.accent, spec.pose);
  if (key === 'scram') rider.position.y -= SEAT_DROP;
  lean.add(model, rider);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.07, 0.8, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 3, 8), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  flame.rotation.x = -Math.PI / 2;
  flame.position.set(-0.2, spec.exhaust === 'upswept' ? 0.54 : 0.36, -1.38);
  flame.visible = false;
  lean.add(flame);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 2.5),
    new THREE.MeshBasicMaterial({ map: blobShadow, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow, lean);

  const front = model.getObjectByName('Wheel_Front');
  const rear = model.getObjectByName('Wheel_Rear');
  const fork = model.getObjectByName('Fork');
  const forkRest = fork.quaternion.clone();
  const steerAxis = new THREE.Vector3(0, 1, 0);
  const steerQ = new THREE.Quaternion();

  return {
    root,
    lean,
    flame,
    update(dt, speed, roll, steer) {
      const spin = (speed / WHEEL_RADIUS) * dt;
      front.rotateX(spin);
      rear.rotateX(spin);
      lean.rotation.z = roll;
      fork.quaternion.copy(forkRest).multiply(steerQ.setFromAxisAngle(steerAxis, steer));
    },
  };
}
