import { rearView, windshield, textureFile } from "./night.js";
import { cockpit } from "./cockpit.js";
import { firForest, snowTrail, tyreTracks } from "./winter.js";
import * as T from "./three.module.js";
import { vehicle, box } from "./models.js";
import { road, clamp } from "./race.js";
const renderer = new T.WebGLRenderer({
  antialias: true,
  powerPreference: "high-performance",
});
document.body.prepend(renderer.domElement);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(60, 1, 0.05, 270);
export function resize() {
  renderer.setPixelRatio(
    Math.min(1.5, devicePixelRatio) *
      Number(document.querySelector("#quality").value),
  );
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
window.onresize = resize;
resize();
function texture(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
scene.background = new T.Color(0x272931);
scene.fog = new T.FogExp2(0x30313a, 0.0235);
const sky = new T.HemisphereLight(0xc6d4ec, 0x423837, 0.36);
scene.add(sky);
const moon = new T.DirectionalLight(0xbac6d6, 0.37);
moon.position.set(-5, 8, -3);
scene.add(moon);
const snowTex = textureFile("snow_02_Diffuse");
const normals = textureFile("snow_02_nor_gl", false);
const heightMap = textureFile("snow_02_Displacement", false);
const roadSurface = new T.MeshPhongMaterial({
  map: snowTex,
  normalMap: normals,
  normalScale: new T.Vector2(0.44, 0.44),
  specular: 0x49464a,
  shininess: 24,
});
// Soften and displace the edges of the packed tracks in road coordinates.
const beamFrame = new T.Vector4();
roadSurface.onBeforeCompile = (shader) => {
  shader.uniforms.beamFrame = { value: beamFrame };
  shader.vertexShader =
    "varying vec2 roadXZ;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nroadXZ=position.xz;",
    );
  shader.uniforms.heightTex = { value: heightMap };
  shader.fragmentShader =
    "varying vec2 roadXZ; uniform vec4 beamFrame; uniform sampler2D heightTex;\n" +
    shader.fragmentShader
      .replace(
        "#include <map_fragment>",
        `
 #include <map_fragment>
 vec2 uvRoad=vMapUv;
 float rutNoise=texture2D(heightTex,uvRoad*vec2(3.3,.77)).r-.5;
 float r=abs(uvRoad.x-.5+.022*sin(uvRoad.y*1.16)+rutNoise*.046);
 float rut=smoothstep(.014,.056,abs(r-.096));
 float packed=1.-smoothstep(.19,.39,r+rutNoise*.09);
 diffuseColor.rgb*=mix(.64,1.02,rut)*mix(1.,.83,packed)*(.88+.30*rutNoise);
 `,
      )
      .replace(
        "#include <opaque_fragment>",
        `
 // Add the long, flat, asymmetric part of the beams on the snow.
 vec2 delta=roadXZ-beamFrame.xy;
 float forward=dot(delta,beamFrame.zw);
 float along=dot(delta,vec2(-beamFrame.w,beamFrame.z));
 float halfWidth=2.2+.13*max(0.,forward);
 float cut=1.-smoothstep(17.,44.,forward-max(0.,along));
 float spill=smoothstep(2.,8.,forward)*cut*(1.-smoothstep(.22,1.5,abs(along-.28)/halfWidth));
 outgoingLight+=diffuseColor.rgb*vec3(.61,.57,.49)*spill;
 #include <opaque_fragment>
 `,
      );
};
const ground = new T.Mesh(
  new T.PlaneGeometry(600, 600),
  new T.MeshLambertMaterial({ color: 0x93a8c2 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.04;
scene.add(ground);
const geo = new T.PlaneGeometry(19, 300, 38, 150);
geo.rotateX(-Math.PI / 2);
scene.add(new T.Mesh(geo, roadSurface));
geo.attributes.position.setUsage(T.DynamicDrawUsage);
const glow = texture(128, 128, (c) => {
  let g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.1, "#ffffff83");
  g.addColorStop(0.4, "#ffffff25");
  g.addColorStop(1, "#ffffff00");
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
});
function halo(g, x, y, z, color, size) {
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: glow,
      color,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  s.position.set(x, y, z);
  s.scale.setScalar(size);
  g.add(s);
  return s;
}
const lamps = Array.from({ length: 6 }, () => {
  const g = new T.Group();
  scene.add(g);
  box(g, 0x263449, 0, 3, 0, 0.115, 6, 0.115);
  box(g, 0x293546, -0.9, 6, 0, 2, 0.09, 0.1);
  box(g, 0xffe2a3, -1.73, 5.89, 0, 0.72, 0.15, 0.36, true);
  g.haze = halo(g, -1.73, 5.78, 0, 0xffbb67, 17);
  g.streak = halo(g, -1.73, 5.82, 0, 0xffcb87, 8);
  g.streak.scale.set(16, 0.165, 1);
  g.flare = halo(g, -1.73, 5.8, 0, 0xffedd7, 2.1);
  g.haze.material.opacity = 0.69;
  g.haze.material.fog = g.streak.material.fog = g.flare.material.fog = false;
  g.streak.material.opacity = 0.6;
  return g;
});
const warm = [0, 1].map(() => {
  const l = new T.PointLight(0xffb060, 153, 28, 1.92);
  scene.add(l);
  return l;
});
const beams = [-1, 1].map((side) => {
  const light = new T.SpotLight(0xfff5e6, 56, 62, 0.485, 0.92, 0.82);
  scene.add(light, light.target);
  return light;
});
const brakeGlow = new T.PointLight(0xff1622, 1.2, 3.9, 1.5);
scene.add(brakeGlow);
const tracks = tyreTracks(scene);
const powder = snowTrail(scene, glow);
const batch = (geo, c, n, basic = false) => {
  const m = new T.InstancedMesh(
    geo,
    basic
      ? new T.MeshBasicMaterial({ color: c })
      : new T.MeshLambertMaterial({ color: c, flatShading: true }),
    n,
  );
  scene.add(m);
  m.frustumCulled = false;
  return m;
};
const trunk = batch(new T.CylinderGeometry(0.037, 0.158, 1, 8), 0x312a30, 420);
const trees = firForest(scene, 420);
trunk.material.map = textureFile("pine_bark_Diffuse");
trunk.material.color.set(0xededed);
const posts = batch(new T.BoxGeometry(), 0x62483a, 100, false);
const pin = batch(new T.BoxGeometry(), 0xffbc74, 100, true);
const dummy = new T.Object3D();
function set(m, i, x, y, z, a, b, c, rot = 0) {
  dummy.position.set(x, y, z);
  dummy.scale.set(a, b, c);
  dummy.rotation.y = rot;
  dummy.updateMatrix();
  m.setMatrixAt(i, dummy.matrix);
}
const rand = (i) => {
  let a = Math.sin(i * 73.45) * 19372;
  return a - Math.floor(a);
};
const flag = new T.Group();
scene.add(flag);
for (let i of [-1, 1]) box(flag, 0xff5318, i * 5, 2.6, 0, 0.18, 5.2, 0.18);
for (let i = 0; i < 20; i++)
  for (let j = 0; j < 2; j++)
    box(
      flag,
      (i + j) % 2 ? 0xffffff : 0x101422,
      i * 0.5 - 4.75,
      5 + j * 0.5,
      0,
      0.5,
      0.5,
      0.14,
      true,
    );
let previous = "";
function landscape(s, seed) {
  const base = Math.floor(s / 10) * 10,
    key = base + "_" + seed;
  if (previous === key) return;
  previous = key;
  ground.position.z = -base;
  for (let i = 0; i <= 150; i++) {
    const d = base + 250 - i * 2,
      x = road(d, seed).x;
    for (let j = 0; j <= 38; j++) {
      const lateral = (j - 19) * 0.5;
      const edge = Math.min(
        1,
        Math.max(
          0,
          (Math.abs(lateral) - 3.9 + Math.sin(d * 0.42 + j * 0.14) * 0.26) /
            2.7,
        ),
      );
      const bank =
        edge *
        edge *
        (3 - 2 * edge) *
        (0.46 +
          rand(d + j * 0.23) * 0.25 +
          0.15 * Math.sin(0.42 * d + j * 0.14));
      const index = i * 39 + j;
      geo.attributes.position.setXYZ(
        index,
        x + lateral,
        bank + 0.015 * rand((index % 39) + d),
        -d,
      );
      geo.attributes.uv.setXY(index, 0.5 + lateral / 10, d / 10);
    }
  }
  geo.computeVertexNormals();
  geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = true;
  geo.computeBoundingSphere();
  for (let i = 0; i < 420; i++) {
    const row = i % 140,
      j = i % 2 ? 1 : -1,
      k = Math.floor(i / 140),
      d =
        Math.floor(base / 3) * 3 -
        30 +
        Math.floor(row / 2) * 3 +
        rand((i % 2) + k * 13) * 2;
    const n = d + 13 * j + k * 5,
      x =
        road(d, seed).x +
        j * ((d < 0 && j < 0 ? 27 : 7.3) + k * 5 + rand(n) * (k ? 14 : 0.65)),
      h = 5 + rand(n + 11) * 8;
    set(trunk, i, x, h * 0.425, -d, 1, h * 0.85, 1);
    const width = Math.min(h * 0.52, k ? 6 : 4.95);
    for (let plane = 0; plane < 3; plane++) {
      const id = i * 3 + plane;
      set(trees, id, x, h * 0.5, -d, width, h, 1, n + (plane * Math.PI) / 3);
      trees.setColorAt(id, new T.Color().setScalar(0.62 + rand(n) * 0.45));
    }
  }
  for (let i = 0; i < 50; i++) {
    const d = base - 30 + Math.floor(i / 2) * 10,
      x = road(d, seed).x + (i % 2 ? 1 : -1) * 5.17;
    set(posts, i, x, 0.48, -d, 0.078, 0.96, 0.078);
    set(pin, i, x, 0.86, -d, 0.09, 0.086, 0.09);
  }
  for (const m of [trunk, trees, posts, pin])
    m.instanceMatrix.needsUpdate = true;
  posts.count = pin.count = 50;
  trees.instanceColor.needsUpdate = true;
  lamps.forEach((g, i) => {
    const d = Math.floor((base + 18) / 40) * 40 - 25 + 40 * i;
    g.position.set(road(d, seed).x + 5.75, 0, -d);
    g.cool = ((d + 25) / 40) % 2 !== 0;
    g.haze.material.color.set(g.cool ? 0xbbd0fe : 0xffb05c);
    g.streak.material.color.copy(g.haze.material.color);
    g.flare.material.color.set(g.cool ? 0xe8f4ff : 0xffe0af);
  });
  flag.position.set(road(2500, seed).x, 0, -2500);
}
const flakeTexture = texture(32, 32, (c) => {
  const gradient = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, "white");
  gradient.addColorStop(0.44, "#ffffffae");
  gradient.addColorStop(1, "#ffffff00");
  c.fillStyle = gradient;
  c.fillRect(0, 0, 32, 32);
});
const flakes = new T.BufferGeometry(),
  data = Float32Array.from({ length: 10200 }, () => Math.random() * 36 - 18);
flakes.setAttribute("position", new T.BufferAttribute(data, 3));
const snow = new T.Points(
  flakes,
  new T.PointsMaterial({
    map: flakeTexture,
    size: 0.067,
    opacity: 0.53,
    transparent: true,
    depthWrite: false,
  }),
);
scene.add(snow);
const cars = new Map();
export function prepareCars(players) {
  return Promise.all(
    players.map((p, i) => model(i + "-" + p.car, p.car).ready),
  );
}
// Keep the driver's sight line clear without removing overlapping rivals.
function ghost(g, active) {
  if (active === !!g.ghosted || (!g.shell && g.ready)) return;
  g.ghosted = active;
  g.traverse((m) => {
    if (!m.isMesh && !m.isSprite) return;
    if (active) {
      m.normalMat = m.material;
      if (!m.ghostMat) {
        m.ghostMat = m.material.clone();
        m.ghostMat.transparent = true;
        m.ghostMat.opacity *= 0.22;
        m.ghostMat.depthWrite = false;
      }
      m.material = m.ghostMat;
    } else if (m.normalMat) m.material = m.normalMat;
  });
}
const tags = Array.from({ length: 4 }, () => {
  const el = document.createElement("span");
  el.className = "rival";
  document.querySelector("#hud").append(el);
  return el;
});
export const colors = ["#ff804d", "#5be4ff", "#c7a4ff", "#ffd761"];
function markers(players, me, seed) {
  camera.updateMatrixWorld();
  const used = [];
  tags.forEach((tag, i) => {
    const p = players[i];
    tag.hidden = !p || p === me;
    if (tag.hidden) return;
    const d = p.s - me.s;
    const pt = new T.Vector3(
      road(p.s, seed).x + p.x,
      [1.8, 2, 2.25, 2][p.car],
      -p.s,
    ).project(camera);
    const off =
      pt.z > 1 || pt.z < -1 || Math.abs(pt.x) > 0.92 || Math.abs(d) > 80;
    let left = off ? (p.x < me.x ? 0.08 : 0.92) : 0.5 + pt.x * 0.5;
    let top = off
      ? d < 0
        ? 0.72
        : 0.36
      : clamp(0.5 - pt.y * 0.5 - 0.03, 0.22, 0.7);
    left = clamp(
      left,
      Math.min(0.4, 90 / innerWidth),
      1 - Math.min(0.4, 90 / innerWidth),
    );
    while (
      used.some(
        ([x, y]) =>
          Math.abs(x - left) * innerWidth < 169 &&
          Math.abs(y - top) * innerHeight < 27,
      )
    )
      top -= 28 / innerHeight;
    used.push([left, top]);
    tag.style.left = left * 100 + "%";
    tag.style.top = top * 100 + "%";
    tag.style.borderColor = colors[i];
    const text =
      (off ? (d < 0 ? "↓ " : "↑ ") : "") +
      p.name +
      " · " +
      (p.status || Math.round(Math.abs(d)) + " м");
    if (tag.textContent !== text) tag.textContent = text;
  });
}

function model(id, type) {
  let g = cars.get(id);
  if (!g) {
    g = vehicle(type);
    cars.set(id, g);
    scene.add(g);
    g.glows = [];
    const lampsReady = () =>
      (g.glows = g.lights.map((l) =>
        halo(
          g,
          l.position.x,
          l.position.y,
          l.position.z + 0.06,
          0xff1422,
          0.67,
        ),
      ));
    if (g.ready)
      g.ready.then(lampsReady).catch((err) => {
        console.error(err);
        document.getElementById("spec").textContent =
          "Не удалось загрузить модель. Обновите страницу.";
      });
    else lampsReady();
  }
  return g;
}
const cabin = new T.Group();
camera.add(cabin);
scene.add(camera);
const cabins = new Map();
const bar = new T.Group();
cabin.add(bar);
bar.position.set(0, -0.295, -0.55);
box(bar, 0xffb729, 0, 0, 0, 0.58, 0.029, 0.035);
box(bar, 0x242032, 0, -0.03, 0.075, 0.05, 0.05, 0.18);
for (const sign of [-1, 1]) {
  box(bar, 0x181420, 0.265 * sign, 0.025, 0, 0.058, 0.075, 0.17).rotation.x =
    0.32;
  box(bar, 0xf49623, 0.265 * sign, 0.048, 0.05, 0.065, 0.064, 0.11);
  box(
    bar,
    0x14233f,
    0.265 * sign,
    -0.035,
    0.116,
    0.078,
    0.078,
    0.19,
  ).rotation.x = 0.84;
}
const mirror = rearView(cabin, scene, renderer);
const glass = windshield(cabin);
let lateral = 0,
  yaw = 0;
export function render(players, me, menu, first, seed, mode, dt, wipe, look) {
  const s = me.s,
    b = road(s, seed),
    x = b.x + me.x;
  landscape(s, seed);
  flag.visible = !menu && mode === "sprint";
  for (const g of cars.values()) g.visible = false;
  for (const [slot, p] of players.entries()) {
    const bend = road(p.s, seed),
      g = model(slot + "-" + p.car, p.car);
    g.visible = p !== me || !first;
    ghost(
      g,
      p !== me && p.s - s < 4.8 && p.s - s > -9 && Math.abs(p.x - me.x) < 1.95,
    );
    g.position.set(bend.x + p.x, 0, -p.s);
    g.rotation.set(
      0,
      -Math.atan(bend.slope) - p.angle,
      -p.angle * (p.car === 3 ? 0.8 : 0.075),
    );
    if (g.legs) for (const animate of g.legs) animate(p.s);
    for (const wheel of g.wheels)
      wheel.rotation.set(
        -p.s / wheel.position.y,
        wheel.position.z < 0 ? -p.steer * 0.22 : 0,
        0,
        "YXZ",
      );
    if (g.rear) g.rear.color.set(p.brake ? 0xff6448 : 0xeb1020);
    for (const light of g.glows)
      light.scale.setScalar((p.brake ? 1.32 : 0.62) * (p.car === 2 ? 1.2 : 1));
  }
  const bike = me.car === 3;
  cabin.visible = first && !menu;
  if (cabin.visible && !bike && !cabins.has(me.car)) {
    const interior = cockpit(me.car);
    cabins.set(me.car, interior);
    cabin.add(interior);
  }
  for (const [type, interior] of cabins) {
    interior.visible = type === me.car;
    if (cabin.visible && interior.visible) {
      interior.sides.visible = Math.abs(look) > 0.26;
      interior.update(me);
    }
  }
  cabin.rotation.y = -look;

  glass(wipe, dt, cabin.visible && !bike);
  sky.intensity = menu ? 0.78 : 0.32;
  moon.intensity = menu ? 1.12 : 0.27;
  bar.visible = bike;
  bar.rotation.y = -me.angle;
  camera.fov = menu ? 41 : first ? 78 : 59 + me.v * 0.15;
  camera.updateProjectionMatrix();
  if (menu) {
    const narrow = camera.aspect < 1.1,
      dist =
        (bike ? 0.78 : me.car === 2 ? 1.36 : 1.19) *
        Math.max(1, 1.52 / camera.aspect);
    camera.position.set(-5.25 * dist, 1.55 * dist, 5.65 * dist);
    camera.lookAt(
      narrow ? 0 : bike ? -1.36 : -1.74,
      narrow ? 0.8 - dist * 0.76 : bike ? 0.84 : 1.2,
      narrow ? 0 : bike ? -0.88 : -1.14,
    );
    lateral = yaw = 0;
  } else {
    const smooth = 1 - Math.exp(-dt * 8);
    lateral += (me.x - lateral) * smooth;
    yaw +=
      (Math.atan(b.slope) + me.angle * (first ? 0.58 : 0.39) - yaw) * smooth;
    if (first) {
      camera.position.set(
        x - (bike ? 0 : 0.32) * Math.cos(yaw),
        bike ? 1.58 : me.car === 0 ? 1.2 : 1.48,
        -s - 0.15 - (bike ? 0 : 0.32) * Math.sin(yaw),
      );
      camera.rotation.set(
        -0.082 + 0.013 * me.slip * Math.sin(s * 1.72),
        -yaw + look,
        -me.angle * 0.052,
        "YXZ",
      );
    } else {
      const length =
        (players.length > 1
          ? (7.7 + Math.max(0, players.length - 2) * 1.3) /
            (1 + Math.min(me.v, 10) * 0.023)
          : bike
            ? 4.5
            : 7.1) * Math.max(1, 0.83 / camera.aspect);
      const grid = players.length > 1 ? clamp(1 - me.s / 24, 0, 1) : 0;
      camera.position.set(
        b.x + lateral * (1 - grid) - Math.sin(yaw + look) * length,
        players.length > 1 ? 3.44 : bike ? 2.32 : 3.08,
        -s + Math.cos(yaw + look) * length,
      );
      const center = road(-camera.position.z, seed).x;
      camera.position.x = clamp(
        camera.position.x,
        center - 4.85,
        center + 4.85,
      );
      camera.lookAt(
        x - me.x * grid + Math.sin(yaw + look) * 6,
        1.18,
        -s - Math.cos(yaw + look) * 6,
      );
    }
  }
  const facing = Math.atan(b.slope) + me.angle;
  beamFrame.set(x, -s, Math.sin(facing), -Math.cos(facing));
  beams.forEach((light, i) => {
    const offset = (i ? 1 : -1) * (bike ? 0.08 : 0.652);
    light.position.set(x + offset + Math.sin(facing) * 2, 0.846, -s - 2.25);
    light.target.position.set(
      x + Math.sin(facing) * 23 + offset * 3,
      0,
      -s - 23,
    );
  });
  brakeGlow.position.set(
    x - Math.sin(facing) * 2.38,
    0.238,
    -s + (bike ? 1 : me.car === 2 ? 3.38 : 2.99),
  );
  brakeGlow.intensity = (me.brake ? 3 : 0.41) * (bike ? 0.26 : 1);
  tracks(me, x, facing, menu);
  powder(me, x, dt, camera, menu || first);
  for (const lamp of lamps) {
    const a = Math.max(0, 1 - Math.abs(lamp.position.z + s) / 95);
    lamp.haze.material.opacity = 0.65 * a;
    lamp.streak.material.opacity = 0.56 * a;
    lamp.flare.material.opacity = a;
  }
  const near = lamps
    .slice()
    .sort((a, b) => Math.abs(a.position.z + s) - Math.abs(b.position.z + s));
  warm.forEach((l, i) => {
    l.color.set(near[i].cool ? 0xceddff : 0xffb45e);
    l.position.copy(near[i].position);
    l.position.x -= 1.8;
    l.position.y = 5.65;
  });
  const driftX = clamp(snow.position.x - camera.position.x, -5, 5);
  const driftZ = clamp(snow.position.z - camera.position.z, -12, 12);
  snow.position.copy(camera.position);
  for (let i = 1; i < data.length; i += 3) {
    data[i - 1] += driftX + dt * (0.61 + Math.sin(i * 0.37 + data[i]) * 0.32);
    if (data[i - 1] < -18) data[i - 1] += 36;
    if (data[i - 1] > 18) data[i - 1] -= 36;
    data[i] -= dt * (1.75 + 0.69 * Math.sin(i));
    if (data[i] < -17) data[i] += 35;
    data[i + 1] += driftZ;
    if (data[i + 1] < -18) data[i + 1] += 36;
    if (data[i + 1] > 18) data[i + 1] -= 36;
  }
  flakes.attributes.position.needsUpdate = true;
  if (first && !bike && !menu) mirror(me, x, yaw, dt, camera.aspect);
  markers(players, me, seed);
  renderer.render(scene, camera);
}
