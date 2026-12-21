export const vehicles = [
  ["Mazda3", "BK • 2006 • 5 дверей", 47, 3.02, 1],
  ["Toyota RAV4", "XA30 • 2010 • 4×4", 45, 2.87, 1.08],
  ["Cadillac Escalade", "EXT • V8 • 4×4", 51, 3.54, 0.9],
  ["Бабочка", "Шоссейный велосипед • Турбо", 65, 7, 1.25],
];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const finish = 2500;
// Smooth bends alternating with straight sections. Distance follows the longitudinal axis.
export function road(s, seed = 0) {
  const i = Math.floor((s - 71) / 150),
    t = (s - 71) / 150 - i;
  if (i < 0) return { x: 0, k: 0, slope: 0, next: 71 - s, dir: 1, limit: 80 };
  const offset = (j) =>
    j < 0 ? 0 : (j % 2 ? -1 : 1) * (17 + 6 * Math.sin(j * 3.7 + seed));
  const a = offset(i - 1),
    b = offset(i),
    d = b - a,
    u = Math.min(t * 1.35, 1);
  const delta = u === 1 ? offset(i + 1) - b : d;
  return {
    x: a + (d * (1 - Math.cos(Math.PI * u))) / 2,
    slope: d * 0.014137 * Math.sin(Math.PI * u),
    k: u === 1 ? 0 : d * 0.00039972 * Math.cos(Math.PI * u),
    dir: Math.sign(delta) * (u > 0.5 && u < 1 ? -1 : 1),
    next: u === 1 ? (1 - t) * 150 : 0,
    limit: Math.abs(delta) > 25 ? 65 : 80,
  };
}
export function driver(id, name, car, slot = 0) {
  return {
    id,
    name,
    car,
    x: slot,
    v: 0,
    side: 0,
    s: 0,
    time: 0,
    status: "",
    brake: false,
    angle: 0,
    steer: 0,
    slip: 0,
    yawRate: 0,
    deepSnow: 0,
  };
}
export function drive(p, keys, dt, mode, seed) {
  if (p.status || (!p.time && !(keys & 1))) return;
  const [, , top, acc, grip] = vehicles[p.car],
    bend = road(p.s, seed);
  const steer = !!(keys & 8) - !!(keys & 4),
    hand = !!(keys & 16);
  p.time += dt;
  p.brake = !!(keys & 18);
  const snow = clamp((Math.abs(p.x) - 3.95) / 1.65, 0, 1);
  p.deepSnow = snow;
  const bike = p.car === 3;
  const mass = [1, 1.15, 1.31, 0.75][p.car];
  const braking = !!(keys & 2);
  const gas = !!(keys & 1) && !braking;
  const power = gas ? acc * (1 - (p.v / top) ** 2) * (1 - 0.69 * snow) : -0.56;
  const drag = braking ? 7.65 : hand ? 4.7 : 0;
  p.v = clamp(
    p.v +
      dt *
        (power -
          drag -
          snow * (p.v * 0.78 + (gas ? 0 : 1.7)) -
          p.slip * Math.abs(p.side) * 0.27),
    0,
    top,
  );
  const v = p.v,
    speedFactor = clamp(v / 15, 0, 1);
  // Smooth keyboard input. The wheel unwinds more quickly than it winds up.
  const counter = p.side * steer < 0;
  const response = (!steer ? 11 : counter ? 13 : 7.8) / mass;
  p.steer += (steer - p.steer) * (1 - Math.exp(-dt * response));
  const turn = bend.k * v * v;
  const demand =
    Math.abs(turn) * 0.095 +
    Math.abs(p.steer) * v * 0.026 +
    (braking ? 0.2 : 0) +
    snow * 0.23;
  const lock = hand && !bike;
  const slipTarget =
    speedFactor * (lock ? 1 : clamp((demand / grip - 0.71) * 0.81, 0, 0.82));
  p.slip +=
    (slipTarget - p.slip) *
    (1 - Math.exp(-dt * (slipTarget > p.slip ? 6.4 : counter ? 4.6 : 2.2)));
  // Heading and momentum are independent on ice. The road tangent rotates
  // under the vehicle; passive alignment weakens as the rear tyres break loose.
  const control =
    p.steer * Math.atan2(Math.min(0.54 * v, 8.65), Math.max(7, v));
  const desired =
    control * (0.74 + 0.65 * p.slip) - clamp(bend.k * v * 0.23, -0.1, 0.1);
  const restoring = 74 / mass;
  p.yawRate +=
    dt *
    ((desired - p.angle) * restoring -
      (p.yawRate * (14.8 - 4 * p.slip)) / Math.sqrt(mass));
  p.angle = clamp(p.angle + p.yawRate * dt, -0.79, 0.79);
  const gripRate = grip * (5.4 - 3.9 * p.slip) * (1 - 0.36 * snow);
  const lateralGoal =
    v * Math.sin(p.angle) + p.steer * Math.min(2.65, 0.13 * v);
  const maxForce = grip * (21 - 9 * p.slip) * (braking ? 0.78 : 1);
  const force = clamp((lateralGoal - p.side) * gripRate, -maxForce, maxForce);
  p.side += dt * (force - turn * (1.78 + p.slip * 0.6));
  const sideLimit = Math.min(0.76 * v, 15);
  p.side = clamp(p.side, -sideLimit, sideLimit);
  const forward = Math.sqrt(Math.max(0, v * v - p.side * p.side));
  p.s += (forward * dt) / Math.hypot(1, bend.slope);
  p.x += p.side * dt;
  if (Math.abs(p.x) >= 6.25 + (p.car === 3 ? 0.55 : 0))
    p.status = "Удар в дерево";
  else if (mode === "sprint" && p.s >= finish) {
    p.s = finish;
    p.status = "Финиш";
  }
  if (p.status) p.v = 0;
}
export function clock(t) {
  const n = Math.floor(t * 100);
  return (
    Math.floor(n / 6000) +
    ":" +
    String(Math.floor(n / 100) % 60).padStart(2, "0") +
    "." +
    String(n % 100).padStart(2, "0")
  );
}
