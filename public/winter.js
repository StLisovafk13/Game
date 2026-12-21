import * as T from "./three.module.js";
import { paintMap } from "./trim.js";
// Layered, drooping fir boughs. The same cutout wraps around the trunk on
// three intersecting planes, with per-tree rotation and tint.
export function firForest(scene, count) {
  const tex = paintMap(768, 1536, (c, w, h) => {
    const random = Math.random;
    function stroke(x, y, u, v, size, col) {
      c.strokeStyle = col;
      c.lineWidth = size;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(u, v);
      c.stroke();
    }
    c.lineCap = "round";
    for (let level = 0; level < 35; level++) {
      const t = level / 35,
        base = 1260 - t * 1221 + random() * 27;
      for (const side of [-1, 1]) {
        const span =
          side * (323 * (1 - t) ** 0.71 + 11) * (0.64 + random() * 0.48);
        const drop = 36 + Math.abs(span) * (0.22 + random() * 0.23);
        const jitter = random() * 12;
        const pt = (f) => [
          384 + span * f,
          base +
            drop * (1 - (1 - f) ** 1.6) +
            Math.sin(f * 15 + level) * jitter,
        ];
        stroke(384, base, ...pt(1), 9, "#222e35");
        const size = 6 + Math.abs(span) * 0.145;
        const snow = random() > 0.1;
        for (let k = 0; k < 65; k++) {
          const a = k / 65,
            [x, y] = pt(a),
            s = size * (0.42 + random() * 0.89) * (1 - a * 0.55);
          const u = x + side * s * 0.68,
            v = y + s * (0.86 + random() * 0.68);
          stroke(
            x,
            y,
            u,
            v,
            Math.max(2, s * 0.29),
            level % 3 ? "#122d35" : "#0e222c",
          );
          for (let j = 0; j < 7; j++) {
            const b = j / 7;
            stroke(
              x + (u - x) * b,
              y + (v - y) * b,
              x + (u - x) * b + s * (random() - 0.3) * side,
              y + (v - y) * b + s * 0.54,
              2.2,
              j % 2 ? "#193f4a" : "#31525a",
            );
          }
          if (snow && random() > 0.26) {
            stroke(
              x,
              y,
              x + s * 0.72 * side,
              y + s * 0.55,
              s * 0.72,
              "#657e92",
            );
            stroke(
              x,
              y - s * 0.11,
              x + s * 0.76 * side,
              y + s * 0.26,
              s * 0.44,
              k % 4 ? "#c5d6de" : "#9eb4ca",
            );
            stroke(
              x,
              y - s * 0.25,
              x + s * 0.55 * side,
              y,
              s * 0.22,
              "#edf7ff",
            );
          }
        }
      }
    }
  });
  const material = new T.MeshLambertMaterial({
    map: tex,
    alphaTest: 0.42,
    side: T.DoubleSide,
  });
  const m = new T.InstancedMesh(new T.PlaneGeometry(1, 1), material, count * 3);
  m.frustumCulled = false;
  scene.add(m);
  return m;
}
export function snowTrail(scene, map) {
  const capacity = 110;
  const puffs = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map,
      color: 0xd6edff,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
    capacity,
  );
  puffs.frustumCulled = false;
  scene.add(puffs);
  const particles = [],
    dummy = new T.Object3D();
  let pool = 0,
    prev = 0;
  return (car, x, dt, camera, hide) => {
    if (hide || car.s < prev || !car.time) particles.length = 0;
    prev = car.s;
    const loose = Math.abs(car.x) > 4.2;
    if (!hide && car.v > 3)
      pool += dt * (12 + car.v * 0.56 + car.slip * 61 + (loose ? 49 : 0));
    while (pool >= 1 && particles.length < capacity) {
      const j = Math.random() < 0.5 ? -1 : 1;
      particles.push({
        x: x + j * (car.car === 3 ? 0.06 : 0.84) - Math.sin(car.angle) * 1.39,
        y: 0.16,
        z: -car.s + (car.car === 3 ? 0.58 : 1.75),
        dx: j * (0.34 + Math.random()) - car.side * 0.32,
        dy: 0.3 + Math.random() * (loose ? 2 : 1),
        size: 0.37 + Math.random() * 0.48 + car.slip * 0.72,
        life: 1,
      });
      pool--;
    }
    pool = Math.min(pool, 1);
    let i = 0;
    for (let k = particles.length - 1; k >= 0; k--) {
      const p = particles[k];
      p.life -= dt * 1.86;
      if (p.life <= 0) {
        particles.splice(k, 1);
        continue;
      }
      p.x += dt * p.dx;
      p.y += dt * p.dy;
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.copy(camera.quaternion);
      dummy.scale.setScalar(p.size * (0.12 + Math.sin(p.life * Math.PI)));
      dummy.updateMatrix();
      puffs.setMatrixAt(i++, dummy.matrix);
    }
    puffs.count = i;
    puffs.instanceMatrix.needsUpdate = true;
  };
}

// Keep a short world-space history of the rear contact patches so the curve
// of a drift stays visible after the wheels straighten.
export function tyreTracks(scene) {
  const capacity = 180;
  const strips = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x233551,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
    capacity,
  );
  strips.frustumCulled = false;
  scene.add(strips);
  const piece = new T.Object3D();
  let last = [],
    distance = -1,
    cursor = 0;
  strips.count = 0;
  return (car, x, heading, menu) => {
    if (menu || car.s < distance || car.s - distance > 12 || !car.time) {
      last = [];
      distance = -1;
      cursor = strips.count = 0;
      if (menu || !car.time) return;
    }
    if (car.s - distance < 0.22) return;
    const width = [0.83, 0.865, 0.98, 0][car.car];
    const rear = [1.32, 1.28, 1.54, 0.56][car.car];
    const cs = Math.cos(heading),
      sn = Math.sin(heading);
    for (let i = 0; i < (width ? 2 : 1); i++) {
      const offset = i ? width : -width;
      const end = new T.Vector3(
        x + offset * cs - sn * rear,
        0.012,
        -car.s + offset * sn + cs * rear,
      );
      if (last[i]) {
        const start = last[i];
        piece.position.lerpVectors(start, end, 0.5);
        piece.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
        piece.scale.set(
          width ? 0.185 + car.slip * 0.11 : 0.045,
          1,
          start.distanceTo(end) + 0.012,
        );
        piece.updateMatrix();
        strips.setMatrixAt(cursor, piece.matrix);
        cursor = (cursor + 1) % capacity;
        strips.count = Math.min(capacity, strips.count + 1);
      }
      last[i] = end;
    }
    strips.instanceMatrix.needsUpdate = true;
    distance = car.s;
  };
}
