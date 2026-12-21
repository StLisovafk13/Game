import { interiorSides } from "./fleet.js";
import * as T from "./three.module.js";
import { box } from "./models.js";
import { decal, badge, paintMap, label } from "./trim.js";
const black = 0x10131a,
  leather = 0x22252c,
  steel = 0x8794a6;
function ring(g, x, y, z, r, t, color) {
  const rim = new T.Mesh(
    new T.TorusGeometry(r, t, 14, 64),
    new T.MeshPhongMaterial({ color, shininess: 25 }),
  );
  rim.position.set(x, y, z);
  g.add(rim);
  return rim;
}
function dial(parent, x, y, r, color, rpm) {
  const g = new T.Group();
  parent.add(g);
  g.position.set(x, y, -0.618);
  ring(g, 0, 0, 0, r, 0.005, steel);
  const map = paintMap(384, 384, (c) => {
    c.translate(192, 192);
    c.fillStyle = "#060a10";
    c.beginPath();
    c.arc(0, 0, 190, 0, 7);
    c.fill();
    const n = rpm === "fuel" ? 4 : rpm ? 8 : 12;
    for (let k = 0; k <= n * 5; k++) {
      const a = 2.32 + (k * 4.79) / (n * 5);
      c.fillStyle = rpm && k >= 32 ? "#ff4040" : color;
      c.save();
      c.rotate(a);
      c.fillRect(154 + (k % 5 ? 14 : 0), -2, k % 5 ? 9 : 26, k % 5 ? 2 : 5);
      c.restore();
      if (k % 5 === 0) {
        c.font = "bold 29px Arial";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(
          rpm === "fuel"
            ? ["E", "", "½", "", "F"][k / 5]
            : (k / 5) * (rpm ? 1 : 20),
          124 * Math.cos(a),
          124 * Math.sin(a),
        );
      }
    }
    c.font = "bold 21px Arial";
    c.fillStyle = "#d5e3fc";
    c.fillText(rpm === "fuel" ? "FUEL" : rpm ? "×1000" : "km/h", 0, 58);
  });
  decal(g, 0, 0, 0.001, r * 2, r * 2, map);
  const needle = box(g, 0xff3924, 0, 0, 0.005, r * 0.99, 0.003, 0.003, true);
  needle.geometry = needle.geometry.clone().translate(0.36, 0, 0);
  ring(g, 0, 0, 0.006, 0.007, 0.003, leather);
  return needle;
}
export function cockpit(type) {
  const g = new T.Group(),
    lux = type === 2,
    suv = type === 1;
  const tint = ["#ff9b62", "#b8eaff", "#a1ffed"][type];
  const panel = lux ? 0x513329 : suv ? 0x343b43 : 0x181c23;
  const center = -0.106;
  const sides = interiorSides(type);
  g.add(sides);
  g.sides = sides;
  // Shallow headlining and rubber windshield seal.
  box(g, 0x08090c, 0, 0.518, -0.615, 2.318, 0.221, 0.213);
  box(g, 0x181a1f, 0, 0.409, -0.693, 1.88, 0.021, 0.017);
  // Dash top, hood and windscreen surround.
  box(g, black, 0, -0.378, -0.871, 2.32, 0.299, 0.423);
  box(g, panel, 0, -0.39, -0.746, 2.13, 0.276, 0.204);
  box(g, steel, 0, -0.297, -0.632, 2.12, 0.009, 0.012);
  box(
    g,
    lux ? 0x080c13 : suv ? 0xbcc6cf : 0x511882,
    0,
    -0.354,
    -1.496,
    2,
    0.048,
    0.72,
  ).rotation.x = 0.064;
  for (const j of [-1, 1]) {
    const pillar = box(g, black, j * 0.827, 0.084, -0.785, 0.105, 1.06, 0.097);
    pillar.rotation.z = j * 0.35;
    const trim = box(g, 0x414955, j * 0.797, 0.084, -0.776, 0.012, 1.09, 0.112);
    trim.rotation.z = j * 0.35;
    box(g, leather, j * 0.758, -0.356, -0.528, 0.179, 0.315, 0.796).rotation.y =
      j * 0.27;
  }
  const dash = box(g, black, center, -0.261, -0.66, 0.492, 0.212, 0.072);
  const hood = new T.Mesh(new T.SphereGeometry(1, 48, 22), dash.material);
  hood.position.set(center, -0.248, -0.804);
  hood.scale.set(0.288, 0.141, 0.153);
  g.add(hood);
  const speed = dial(g, center + 0.004, -0.182, 0.074, tint, false);
  const rpm = dial(g, center - 0.157, -0.184, 0.058, tint, true);
  if (!lux) {
    const fuel = dial(g, center + 0.151, -0.184, 0.052, tint, "fuel");
    fuel.rotation.z = 1.93;
  } else {
    decal(
      g,
      center + 0.158,
      -0.206,
      -0.615,
      0.121,
      0.044,
      label("AWD", tint, "#060912", 58),
    );
  }
  // Instrument display and centre console.
  const screen = paintMap(512, 176, (c) => {
    c.fillStyle = "#08121c";
    c.fillRect(0, 0, 512, 176);
  });
  const sx = 0.321,
    sy = lux ? -0.201 : -0.246,
    sw = lux ? 0.313 : 0.245;
  box(g, black, sx, sy, -0.668, sw + 0.037, 0.137, 0.062);
  decal(g, sx, sy, -0.631, sw, 0.105, screen);
  const vents = suv ? [-0.45, 0.14, 0.512] : [-0.45, 0.551];
  for (const x of vents) {
    const y = -0.26;
    if (suv) {
      ring(g, x, y, -0.614, 0.053, 0.006, steel);
      const face = new T.Mesh(new T.CircleGeometry(0.053, 32), dash.material);
      face.position.set(x, y, -0.619);
      g.add(face);
    } else box(g, black, x, y, -0.626, 0.153, 0.094, 0.024);
    for (let i = -2; i <= 2; i++)
      box(
        g,
        0x515664,
        x,
        y + i * 0.013,
        -0.608,
        suv ? 0.071 : 0.132,
        0.004,
        0.009,
      );
    box(g, steel, x, y, -0.599, 0.034, 0.009, 0.007);
  }
  for (let i = -1; i <= 1; i++) {
    ring(g, sx + i * 0.081, sy - 0.102, -0.607, 0.027, 0.005, steel);
    ring(
      g,
      sx + i * 0.081,
      sy - 0.102,
      -0.606,
      0.021,
      0.002,
      lux ? 0x9adcca : 0xf57135,
    );
    box(g, black, sx + i * 0.081, sy - 0.102, -0.624, 0.042, 0.044, 0.032);
  }
  // Three-spoke sport wheel, four-spoke SUV and leather/wood luxury wheel.
  const wheel = new T.Group();
  g.add(wheel);
  wheel.position.set(-0.083, -0.31, -0.485);
  wheel.rotation.x = 0.29;
  wheel.scale.setScalar(0.84);
  ring(wheel, 0, 0, 0, 0.165, 0.016, black);
  ring(wheel, 0, 0, 0.007, 0.151, 0.0026, lux ? 0x956343 : 0x666d79);
  for (const j of [-1, 1]) {
    box(wheel, panel, j * 0.112, -0.009, 0, 0.106, 0.042, 0.03).rotation.z =
      0.12 * j;
    box(
      wheel,
      steel,
      j * 0.111,
      -0.031,
      0.012,
      0.105,
      0.007,
      0.013,
    ).rotation.z = 0.12 * j;
    for (let i = 0; i < 3; i++)
      box(
        wheel,
        0x91a6bb,
        j * (0.088 + i * 0.017),
        -0.006,
        0.017,
        0.009,
        0.005,
        0.002,
        true,
      );
    if (suv || lux)
      box(wheel, panel, j * 0.051, -0.107, 0, 0.033, 0.108, 0.026).rotation.z =
        j * 0.41;
  }
  if (!suv && !lux) box(wheel, steel, 0, -0.105, 0, 0.041, 0.11, 0.023);
  // A palm and curled fingers follow each grip. Sleeves stay aimed at the driver.
  const hands = [];
  const glove = new T.MeshPhongMaterial({
    color: 0x252831,
    specular: 0x535057,
    shininess: 14,
  });
  const cuff = new T.MeshPhongMaterial({ color: 0x111821 });
  const patch = new T.MeshPhongMaterial({
    color: lux ? 0xb8ac97 : suv ? 0x7099b1 : 0xd75a2c,
  });
  const round = new T.SphereGeometry(1, 18, 12);
  function pad(group, mat, x, y, z, w, h, d) {
    const m = new T.Mesh(round, mat);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    group.add(m);
    return m;
  }
  for (const j of [-1, 1]) {
    const hand = new T.Group();
    wheel.add(hand);
    hand.position.set(j * 0.161, 0.031, 0.002);
    pad(hand, glove, j * 0.003, -0.01, 0.025, 0.04, 0.064, 0.031);
    pad(hand, patch, j * 0.003, -0.025, 0.054, 0.03, 0.005, 0.002);
    for (let i = 0; i < 4; i++) {
      const y = 0.043 - i * 0.02;
      pad(hand, glove, -j * 0.008, y, 0.004, 0.038, 0.013, 0.031).rotation.z =
        -j * 0.25;
      pad(hand, patch, -j * 0.02, y, 0.031, 0.004, 0.009, 0.004);
    }
    pad(hand, glove, -j * 0.029, 0.001, 0.031, 0.017, 0.039, 0.019).rotation.z =
      j * 0.53;
    const sleeve = pad(g, cuff, 0, 0, 0, 0.044, 0.044, 0.14);
    hands.push({ hand, sleeve, j });
  }
  const hub = new T.Mesh(new T.SphereGeometry(1, 40, 24), dash.material);
  hub.scale.set(0.084, 0.069, 0.035);
  wheel.add(hub);
  decal(wheel, 0, 0.005, 0.036, 0.058, 0.04, badge(type));
  decal(
    wheel,
    0,
    -0.032,
    0.034,
    0.054,
    0.011,
    label("AIRBAG", "#969baa", "", 45),
  );
  let old = "";
  g.update = (p) => {
    wheel.rotation.z = -p.steer * 1.09 - p.angle * 0.44;
    for (const { hand, sleeve, j } of hands) {
      const wrist = hand.position
        .clone()
        .add(new T.Vector3(j * 0.01, -0.044, 0.026))
        .multiplyScalar(0.84)
        .applyQuaternion(wheel.quaternion)
        .add(wheel.position);
      const elbow = new T.Vector3(j * 0.22 - 0.096, -0.545, -0.146);
      sleeve.position.lerpVectors(wrist, elbow, 0.5);
      sleeve.scale.z = elbow.distanceTo(wrist) * 0.58;
      sleeve.quaternion.setFromUnitVectors(
        new T.Vector3(0, 0, 1),
        elbow.sub(wrist).normalize(),
      );
    }
    speed.rotation.z = 3.96 - (4.79 * p.v * 3.6) / 240;
    const gear = Math.min(6, 1 + Math.floor((p.v * 3.6) / 43));
    rpm.rotation.z =
      3.96 - (4.79 * (0.85 + Math.min(6.9, (p.v * 3.6) / (gear * 9)))) / 8;
    const value = Math.round(p.v * 3.6) + "-" + gear + "-" + p.brake;
    if (value === old) return;
    old = value;
    const c = screen.image.getContext("2d");
    c.fillStyle = "#050b12";
    c.fillRect(0, 0, 512, 176);
    c.fillStyle = tint;
    c.font = "bold 27px Arial";
    c.fillText(["MAZDA  3", "RAV4   4WD", "ESCALADE"][type], 21, 38);
    c.fillText("D" + gear, 427, 38);
    c.fillRect(21, 53, 466, 2);
    c.font = "bold 93px Arial";
    c.fillText(Math.round(p.v * 3.6), 20, 146);
    c.font = "bold 26px Arial";
    c.fillText("km/h", 191, 144);
    c.fillStyle = p.brake ? "#ff6052" : tint;
    c.fillText(p.brake ? "BRAKE" : "❄  SNOW", 337, 123);
    screen.needsUpdate = true;
  };
  return g;
}
