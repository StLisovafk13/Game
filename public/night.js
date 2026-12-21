import * as T from "./three.module.js";
import { paintMap } from "./trim.js";
import { box } from "./models.js";

// One rear camera shared by all cockpits. Render only the road and other drivers.
export function rearView(cabin, scene, renderer) {
  const buffer = new T.WebGLRenderTarget(384, 104);
  const rear = new T.PerspectiveCamera(27, 384 / 104, 0.12, 155);
  const mirror = new T.Group();
  cabin.add(mirror);
  box(mirror, 0x090a0b, 0, 0.103, -0.027, 0.024, 0.154, 0.024);
  box(mirror, 0x070809, 0, 0, 0, 0.305, 0.092, 0.027);
  const face = new T.Mesh(
    new T.PlaneGeometry(0.29, 0.077),
    new T.MeshBasicMaterial({ map: buffer.texture, color: 0xdadce1 }),
  );
  face.position.z = 0.015;
  face.scale.x = -1;
  face.material.side = T.DoubleSide;
  mirror.add(face);
  let elapsed = 1;
  return (me, x, yaw, dt, aspect) => {
    mirror.visible = me.car !== 3;
    if (!mirror.visible) return;
    mirror.position.set(Math.min(0.361, aspect * 0.41 - 0.13), 0.304, -0.591);
    mirror.visible = aspect > 1;
    elapsed += dt;
    if (!mirror.visible || elapsed < 0.067) return;
    elapsed = 0;
    rear.position.set(
      x - Math.sin(yaw) * 2.4,
      1.42,
      -me.s + Math.cos(yaw) * 2.4,
    );
    rear.rotation.set(-0.073, Math.PI - yaw, 0, "YXZ");
    cabin.visible = false;
    renderer.setRenderTarget(buffer);
    renderer.render(scene, rear);
    renderer.setRenderTarget(null);
    cabin.visible = true;
  };
}

// Frost at the edges persists. The swept area slowly collects new droplets.
export function windshield(cabin) {
  const map = paintMap(1536, 864, (c, w, h) => {
    for (let i = 0; i < 16500; i++) {
      const u = Math.random(),
        v = Math.random(),
        r = 0.5 + Math.random() ** 4 * 3.6;
      const edge = Math.max(
        0,
        1 - v * 5,
        Math.abs(u - 0.5) * 4 - 1.42,
        v * 5 - 4,
      );
      if (Math.random() > 0.135 + edge) continue;
      c.fillStyle = "rgba(15,21,25,.27)";
      c.beginPath();
      c.arc(u * w, v * h, r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "rgba(227,239,246," + (0.13 + Math.random() * 0.39) + ")";
      c.beginPath();
      c.arc(u * w, v * h - r * 0.41, r * 0.71, 0, Math.PI * 2);
      c.fill();
    }
  });
  const material = new T.ShaderMaterial({
    uniforms: { drops: { value: map }, wipe: { value: 0 } },
    vertexShader:
      "varying vec2 coord; void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec2 coord; uniform sampler2D drops; uniform float wipe;
 void main(){vec4 d=texture2D(drops,coord);
 float edge=smoothstep(.23,.49,length((coord-.5)*vec2(1.,1.08)));
 float outside=smoothstep(.62,.68,length((coord-vec2(.62,.24))*vec2(1.8,1.)));
 gl_FragColor=vec4(d.rgb,d.a*mix(.52,1.,edge)*mix(1.-wipe,1.,outside));}`,
    transparent: true,
    depthWrite: false,
  });
  const pane = new T.Mesh(new T.PlaneGeometry(2.52, 1.4), material);
  cabin.add(pane);
  pane.position.set(0, 0.018, -0.963);
  pane.renderOrder = 20;
  const arm = new T.Group();
  cabin.add(arm);
  arm.position.set(0.214, -0.268, -0.927);
  box(arm, 0x080b0e, 0, 0.18, 0, 0.009, 0.36, 0.013);
  box(arm, 0x0d1117, 0, 0.492, 0.006, 0.017, 0.465, 0.018).rotation.z = -0.16;
  let phase = 0;
  return (active, dt, show) => {
    pane.visible = arm.visible = show;
    if (!show) return;
    if (active || phase) phase = (phase + dt * 6.4) % (2 * Math.PI);
    if (!active && phase < dt * 6.4 + 0.001) phase = 0;
    arm.rotation.z = 1.66 - (1 - Math.cos(phase)) * 1.081;
    const wipe = material.uniforms.wipe;
    wipe.value = phase
      ? Math.min(0.97, wipe.value + dt * 3)
      : Math.max(0, wipe.value - dt * 0.047);
  };
}
export function textureFile(name, srgb = true) {
  const t = new T.TextureLoader().load("./" + name + ".jpg");
  t.wrapS = t.wrapT = T.RepeatWrapping;
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
