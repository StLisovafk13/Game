import { installModel } from "./fleet.js";
import { paintMap } from "./trim.js";
import * as T from "./three.module.js";
const V = T.Vector3,
  pi = Math.PI;
const dark = 0x101524,
  metal = 0x9aaabd;
const mats = new Map();
function mesh(g, geo, c, x = 0, y = 0, z = 0, lit = false) {
  const key = c + ":" + lit;
  if (!mats.has(key))
    mats.set(
      key,
      lit
        ? new T.MeshBasicMaterial({ color: c })
        : new T.MeshPhongMaterial({
            color: c,
            specular: 0x475165,
            shininess: 35,
            side: T.DoubleSide,
          }),
    );
  const m = new T.Mesh(geo, mats.get(key));
  g.add(m);
  m.position.set(x, y, z);
  return m;
}
const cube = new T.BoxGeometry();
export function box(g, c, x, y, z, w, h, l, lit) {
  const m = mesh(g, cube, c, x, y, z, lit);
  m.scale.set(w, h, l);
  return m;
}
function span(m, p, q) {
  const dir = q.clone().sub(p);
  m.scale.y = dir.length();
  m.position.lerpVectors(p, q, 0.5);
  m.quaternion.setFromUnitVectors(new V(0, 1, 0), dir.normalize());
  return m;
}
function rod(g, c, a, b, r) {
  const p = new V(...a),
    q = new V(...b);
  const m = mesh(g, new T.CylinderGeometry(r, r, 1, 10), c);
  return span(m, p, q);
}
function ring(g, c, x, y, z, r, t) {
  const m = mesh(g, new T.TorusGeometry(r, t, 10, 36), c, x, y, z);
  m.rotation.y = pi / 2;
  return m;
}
function wheel(g, x, y, z, bike) {
  const w = new T.Group();
  g.add(w);
  w.position.set(x, y, z);
  g.wheels.push(w);
  ring(w, 0x0b0d14, 0, 0, 0, y - (bike ? 0.027 : 0.085), bike ? 0.027 : 0.085);
  if (!bike) rod(w, 0x10121b, [-0.115, 0, 0], [0.115, 0, 0], y - 0.052);
  const a = bike ? 0 : Math.sign(x) * 0.12,
    r = y - (bike ? 0.06 : 0.128);
  ring(w, bike ? 0xffb54d : metal, a, 0, 0, r, 0.017);
  rod(w, metal, [a - 0.035, 0, 0], [a + 0.035, 0, 0], bike ? 0.036 : 0.065);
  for (let i = 0; i < (bike ? 18 : 10); i++) {
    const t = (i * pi) / (bike ? 9 : 5);
    rod(
      w,
      metal,
      [a, 0, 0],
      [a, Math.sin(t) * r, Math.cos(t) * r],
      bike ? 0.004 : 0.015,
    );
  }
}
function cycle(g) {
  const gold = 0xffaf27,
    A = [0, 0.36, 0.56],
    B = [0, 0.32, 0.04],
    C = [0, 0.89, 0.19],
    D = [0, 0.86, -0.43],
    E = [0, 0.36, -0.56];
  for (const [a, b] of [
    [A, B],
    [A, C],
    [B, C],
    [C, D],
    [D, B],
    [D, E],
    [C, [0, 1, 0.2]],
    [D, [0, 1, -0.54]],
  ])
    rod(g, gold, a, b, 0.029);
  for (const z of [-0.56, 0.56]) wheel(g, 0, 0.36, z, true);
  rod(g, dark, [-0.26, 1, -0.54], [0.26, 1, -0.54], 0.025);
  box(g, dark, 0, 1, 0.2, 0.17, 0.06, 0.27);
  ring(g, metal, 0.05, 0.32, 0.04, 0.105, 0.013);
  for (let i = 0; i < 10; i++)
    box(
      g,
      [0xff3260, 0x16cceb, 0x433892][i % 3],
      0,
      0.88,
      0.15 - i * 0.06,
      0.065,
      0.065,
      0.035,
    ).rotation.z = i;
  const suit = 0x17233b;
  g.legs = [];
  rod(g, suit, [0, 1.06, 0.16], [0, 1.42, -0.25], 0.165);
  rod(g, gold, [0, 1.26, -0.08], [0, 1.43, -0.26], 0.178);
  mesh(g, new T.SphereGeometry(0.155, 18, 12), gold, 0, 1.57, -0.35).scale.z =
    1.25;
  box(g, dark, 0, 1.56, -0.47, 0.29, 0.08, 0.18);
  for (const sign of [-1, 1]) {
    const arm = [0.2 * sign, 1.17, -0.31];
    rod(g, suit, [0.14 * sign, 1.4, -0.24], arm, 0.057);
    rod(g, suit, arm, [0.23 * sign, 1, -0.54], 0.045);
    const knee = [0.1 * sign, 0.7, -0.17];
    const thigh = rod(g, suit, [0.09 * sign, 1.06, 0.15], knee, 0.09);
    const shin = rod(
      g,
      suit,
      knee,
      [0.1 * sign, 0.32, 0.04 + sign * 0.14],
      0.059,
    );
    const shoe = box(
      g,
      gold,
      0.1 * sign,
      0.32,
      0.04 + sign * 0.14,
      0.1,
      0.08,
      0.23,
    );
    const crank = rod(
      g,
      metal,
      [0, 0.32, 0.04],
      [0.1 * sign, 0.32, 0.04 + sign * 0.14],
      0.014,
    );
    const hip = new V(0.09 * sign, 1.06, 0.15),
      pivot = new V(0.1 * sign, 0.32, 0.04);
    g.legs.push((distance) => {
      const y = sign * 0.142 * Math.sin(distance * 0.84),
        z = sign * 0.142 * Math.cos(distance * 0.84);
      shoe.position.set(0.1 * sign, 0.32 + y, 0.04 + z);
      const joint = new V(
        0.1 * sign,
        0.7 + y * 0.65,
        -0.165 - y * 0.5 + z * 0.25,
      );
      span(thigh, hip, joint);
      span(shin, joint, shoe.position);
      span(crank, pivot, shoe.position);
    });
  }
  g.lights.push(box(g, 0xff2030, 0, 0.93, 0.29, 0.12, 0.06, 0.04, true));
}
export function vehicle(type) {
  const g = new T.Group();
  g.wheels = [];
  g.lights = [];
  const bike = type === 3;
  const shadow = mesh(g, new T.PlaneGeometry(2, 2), dark, 0, 0.025, 0);
  shadow.rotation.x = -pi / 2;
  shadow.scale.set(bike ? 0.64 : 1.67, bike ? 1.4 : 3.38, 1);
  shadow.material = new T.MeshBasicMaterial({
    color: 0x031023,
    transparent: true,
    opacity: 0.93,
    depthWrite: false,
    map: paintMap(256, 256, (c) => {
      const grad = c.createRadialGradient(128, 128, 20, 128, 128, 128);
      grad.addColorStop(0, "#fff");
      grad.addColorStop(0.57, "#ffffffe8");
      grad.addColorStop(1, "#ffffff00");
      c.fillStyle = grad;
      c.fillRect(0, 0, 256, 256);
    }),
  });
  if (bike) {
    cycle(g);
    return g;
  }
  g.ready = installModel(g, type);
  return g;
}
