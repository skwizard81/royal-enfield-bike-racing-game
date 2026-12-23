import * as THREE from 'three';

/** Bullet streaks and impact flashes, reused from a small pool. */
export function createEffects(scene) {
  const add = (geometry, color) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, life: 0 };
  };
  const streakGeo = new THREE.BoxGeometry(0.07, 0.07, 1);
  const sparkGeo = new THREE.IcosahedronGeometry(0.28, 0);
  const streaks = Array.from({ length: 16 }, () => add(streakGeo, [6, 4, 1]));
  const sparks = Array.from({ length: 16 }, () => add(sparkGeo, [7, 2.5, 0.6]));
  let next = 0;

  return {
    shot(from, to, hit) {
      const i = next++ % streaks.length;
      const streak = streaks[i];
      streak.mesh.position.lerpVectors(from, to, 0.5);
      streak.mesh.scale.z = from.distanceTo(to);
      streak.mesh.lookAt(to);
      streak.mesh.visible = true;
      streak.life = 0.09;
      if (hit) this.spark(to);
    },
    spark(at) {
      const spark = sparks[next++ % sparks.length];
      spark.mesh.position.copy(at);
      spark.mesh.visible = true;
      spark.life = 0.18;
    },
    update(dt) {
      for (const e of [...streaks, ...sparks]) {
        if (!e.mesh.visible) continue;
        e.life -= dt;
        e.mesh.rotation.z += dt * 20;
        e.mesh.visible = e.life > 0;
      }
    },
  };
}
