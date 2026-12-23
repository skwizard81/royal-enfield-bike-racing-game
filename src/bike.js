import { SEAT_DROP } from './scram.js';
import * as THREE from 'three';
import { createEnfield, GRIPS, MODELS } from './enfield.js';
import { createRider, rightArm } from './rider.js';
import { createAimingArm } from './gunner.js';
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

  const rider = createRider(look.suit, look.accent, spec.pose, look.name);
  if (key === 'scram') rider.position.y -= SEAT_DROP;
  lean.add(model, rider);

  // While kicking or aiming, the seated limb is cut away and a posed one takes its place.
  const arm = rightArm(spec.pose);
  const cut = {
    kickSide: { value: 0 },
    armOut: { value: 0 },
    shoulder: { value: new THREE.Vector3(...arm.shoulder) },
    elbow: { value: new THREE.Vector3(...arm.elbow) },
    wrist: { value: new THREE.Vector3(...arm.wrist) },
  };
  rider.traverse((o) => {
    if (!o.userData.body) return;
    const material = o.material.clone();
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, cut);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vRest;
          uniform float kickSide;
          uniform float armOut;
          uniform vec3 shoulder;
          uniform vec3 elbow;
          uniform vec3 wrist;
          float along(vec3 a, vec3 b) { return clamp(dot(vRest - a, b - a) / dot(b - a, b - a), 0.0, 1.0); }`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (vRest.x * kickSide > 0.09 && vRest.y < 0.9 && vRest.z > -0.3) discard;
          if (armOut > 0.5) {
            float upper = along(shoulder, elbow);
            if (upper > 0.25 && distance(vRest, mix(shoulder, elbow, upper)) < 0.09) discard;
            if (distance(vRest, mix(elbow, wrist, along(elbow, wrist))) < 0.08) discard;
            if (distance(vRest, wrist) < 0.15) discard;
          }`);
    };
    material.customProgramCacheKey = () => 'limbs';
    o.material = material;
  });
  // Elbow and hand armor on the right arm, hidden with it.
  const armPads = rider.children.filter((o) => o.geometry?.type === 'SphereGeometry' && o.position.x < 0 && o.position.y > 0.95);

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

  const glove = new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.5 });
  const aimer = createAimingArm(arm.shoulder, suit, glove);
  aimer.arm.position.y += rider.position.y;
  const slung = rider.getObjectByName('SlungRifle');
  lean.add(leg, aimer.arm);

  /** Swings the arm toward a point in the world, or straight ahead without one. */
  function point(target) {
    let yaw = 0;
    let pitch = 0;
    if (target) {
      lean.updateWorldMatrix(true, false);
      const local = lean.worldToLocal(target.clone()).sub(aimer.arm.position);
      yaw = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -1.4, 1.4);
      pitch = THREE.MathUtils.clamp(-Math.atan2(local.y, Math.hypot(local.x, local.z)), -0.35, 0.35);
    }
    aimer.arm.rotation.set(pitch, yaw, 0, 'YXZ');
  }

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
    point,
    /** World position of the end of the barrel. */
    muzzle() {
      aimer.arm.updateWorldMatrix(true, true);
      return aimer.muzzle.getWorldPosition(new THREE.Vector3());
    },
    /** Shows kicks, the raised rifle, and the rider thrown off the bike. */
    act({ kicking, kickSide: side, firing, aiming, down, fallSide }, dt) {
      // Positive `side` is to the rider's right, which is -X on the model.
      cut.kickSide.value = kicking > 0 ? -side : 0;
      leg.visible = kicking > 0;
      leg.scale.x = -side;
      const armed = aiming > 0 && down <= 0;
      cut.armOut.value = armed ? 1 : 0;
      aimer.arm.visible = armed;
      aimer.flash.visible = firing > 0.04;
      slung.visible = !armed;
      for (const pad of armPads) pad.visible = !armed;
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
