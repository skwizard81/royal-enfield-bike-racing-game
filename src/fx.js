import * as THREE from 'three';
import { MOBILE } from './device.js';
import { canvasTexture } from './util.js';
import { ballGeometry, water } from './thrower.js';

/** Water balls, splashes, kick flashes and dust, reused from small pools. */
export function createEffects(scene) {
  const add = (geometry, color) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, life: 0 };
  };
  const sparkGeo = new THREE.IcosahedronGeometry(0.28, 0);
  const balls = Array.from({ length: 12 }, () => {
    const mesh = new THREE.Mesh(ballGeometry, water);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, t: 0, time: 1, from: null, aim: null };
  });
  const drop = new THREE.SphereGeometry(0.06, 6, 5);
  const drops = Array.from({ length: MOBILE ? 48 : 120 }, () => {
    const mesh = new THREE.Mesh(drop, water);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, life: 0, v: new THREE.Vector3() };
  });
  let wet = 0;
  let thrown = 0;
  const sparks = Array.from({ length: 16 }, () => add(sparkGeo, [7, 2.5, 0.6]));
  let next = 0;

  // Puffs of dirt thrown up behind the back wheels.
  const puff = canvasTexture(64, 64, (g) => {
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, 'rgba(255,255,255,0.9)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
  });
  const clouds = Array.from({ length: MOBILE ? 40 : 120 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xb28663, transparent: true, depthWrite: false }));
    sprite.visible = false;
    scene.add(sprite);
    return { sprite, life: 0, size: 1 };
  });
  let cloud = 0;

  return {
    dust(at, size = 1) {
      const c = clouds[cloud++ % clouds.length];
      c.sprite.position.copy(at);
      c.sprite.position.x += (Math.random() - 0.5) * 0.4;
      c.sprite.position.z += (Math.random() - 0.5) * 0.4;
      c.size = size;
      c.life = 0.7;
      c.sprite.visible = true;
    },
    /**
     * Sends a ball from `from()` to `aim()`. Both are read every frame, so the ball travels with the
     * moving race. A fixed launch point would be left behind at speed.
     */
    lob(from, aim, time) {
      const ball = balls[thrown++ % balls.length];
      Object.assign(ball, { t: 0, time, from, aim });
      ball.mesh.position.copy(from());
      ball.mesh.visible = true;
    },
    splash(at) {
      for (let i = 0; i < 24; i++) {
        const d = drops[wet++ % drops.length];
        d.mesh.position.copy(at);
        d.v.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(7);
        d.life = 0.45;
        d.mesh.visible = true;
      }
    },
    spark(at) {
      const spark = sparks[next++ % sparks.length];
      spark.mesh.position.copy(at);
      spark.mesh.visible = true;
      spark.life = 0.18;
    },
    update(dt) {
      for (const c of clouds) {
        if (!c.sprite.visible) continue;
        c.life -= dt;
        c.sprite.position.y += dt * 0.7;
        c.sprite.scale.setScalar(c.size * (0.5 + (0.7 - c.life) * 2.6));
        c.sprite.material.opacity = Math.max(0, c.life) * 0.55;
        c.sprite.visible = c.life > 0;
      }
      for (const b of balls) {
        if (!b.mesh.visible) continue;
        b.t += dt / b.time;
        const to = b.aim();
        b.mesh.position.lerpVectors(b.from(), to, Math.min(1, b.t));
        b.mesh.position.y += Math.sin(Math.PI * Math.min(1, b.t)) * 1.4;
        // Wobbles like a filled balloon.
        const wobble = Math.sin(b.t * 30) * 0.18;
        b.mesh.scale.set(1 + wobble, 1 - wobble, 1);
        if (b.t >= 1) {
          b.mesh.visible = false;
          this.splash(to);
        }
      }
      for (const d of drops) {
        if (!d.mesh.visible) continue;
        d.life -= dt;
        d.v.y -= 14 * dt;
        d.mesh.position.addScaledVector(d.v, dt);
        d.mesh.visible = d.life > 0;
      }
      for (const e of sparks) {
        if (!e.mesh.visible) continue;
        e.life -= dt;
        e.mesh.rotation.z += dt * 20;
        e.mesh.visible = e.life > 0;
      }
    },
  };
}
