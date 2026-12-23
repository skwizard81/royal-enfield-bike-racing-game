import { SEAT_DROP } from './scram.js';
import * as THREE from 'three';
import { createEnfield, GRIPS, MODELS } from './enfield.js';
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

  // While kicking, the seated leg on that side is hidden and a stretched one takes its place.
  const kickSide = { value: 0 };
  rider.traverse((o) => {
    if (!o.isMesh) return;
    // Some parts, such as the helmet, have several materials.
    const patch = (source) => {
      const material = source.clone();
      material.onBeforeCompile = (shader) => {
        shader.uniforms.kickSide = kickSide;
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nuniform float kickSide;')
          .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vRest.x * kickSide > 0.09 && vRest.y < 0.9 && vRest.z > -0.3) discard;');
      };
      material.customProgramCacheKey = () => 'kick';
      return material;
    };
    o.material = Array.isArray(o.material) ? o.material.map(patch) : patch(o.material);
  });
  const suit = new THREE.MeshStandardMaterial({ color: look.suit, roughness: 0.55 });
  const trim = new THREE.MeshStandardMaterial({ color: look.accent, roughness: 0.45 });
  const limb = (a, b, r, material) => {
    const from = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(from);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, dir.length(), 4, 8), material);
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
  };
  const leg = new THREE.Group();
  leg.add(limb([0.12, 0.92, -0.26], [0.52, 0.86, -0.12], 0.085, suit), limb([0.52, 0.86, -0.12], [0.92, 0.72, -0.02], 0.065, trim), limb([0.93, 0.7, -0.04], [1.02, 0.74, 0.1], 0.06, suit));
  leg.visible = false;

  // Pistol, shown in the right hand while firing.
  const metal = new THREE.MeshStandardMaterial({ color: 0x15161a, metalness: 0.8, roughness: 0.35 });
  const gun = new THREE.Group();
  gun.add(limb([0, 0.04, -0.02], [0, 0.04, 0.24], 0.028, metal), limb([0, -0.05, -0.02], [0, 0.03, 0.02], 0.026, metal));
  const blast = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 4, 1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  blast.position.set(0, 0.04, 0.46);
  gun.add(blast);
  // The bike faces +Z, so its right hand is on the -X side.
  const hand = GRIPS[spec.pose];
  gun.position.set(-hand[0] + 0.03, hand[1] + 0.05, hand[2] + 0.02);
  gun.visible = false;
  lean.add(leg, gun);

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
    rider,
    /** Shows kicks, the gun, and the rider thrown off the bike. */
    act({ kicking, kickSide: side, firing, down, fallSide }, dt) {
      // Positive `side` is to the rider's right, which is -X on the model.
      kickSide.value = kicking > 0 ? -side : 0;
      leg.visible = kicking > 0;
      leg.scale.x = -side;
      gun.visible = firing > 0;
      if (down > 0) {
        if (rider.parent !== root) root.add(rider);
        const k = 1 - Math.exp(-6 * dt);
        rider.position.x += (-fallSide * 1.5 - rider.position.x) * k;
        rider.position.y += (0.25 - rider.position.y) * k;
        rider.rotation.z += (fallSide * 1.5 - rider.rotation.z) * k;
      } else if (rider.parent !== lean) {
        lean.add(rider);
        rider.position.set(0, key === 'scram' ? -SEAT_DROP : 0, 0);
        rider.rotation.set(0, 0, 0);
      }
    },
    update(dt, speed, roll, steer) {
      const spin = (speed / WHEEL_RADIUS) * dt;
      front.rotateX(spin);
      rear.rotateX(spin);
      lean.rotation.z = roll;
      fork.quaternion.copy(forkRest).multiply(steerQ.setFromAxisAngle(steerAxis, steer));
    },
  };
}
