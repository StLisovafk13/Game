import { bodyParts } from "./body.js";
import * as T from "./three.module.js";
import { finishMaterial, label, badge, decal } from "./trim.js";

// Local, compressed meshes. Positions are in tenths of a millimetre, normals
// in signed fixed point. Each chunk has a material tag and a wheel pivot.
const library = new Map();
async function decode(name) {
  const response = await fetch("./" + name + ".mesh");
  if (!response.ok) throw Error(name + " " + response.status);
  const bytes = await response.arrayBuffer();

  const parts = [];
  for (let offset = 0; offset < bytes.byteLength;) {
    const tag = new TextDecoder()
      .decode(new Uint8Array(bytes, offset, 12))
      .split("\0")[0];
    const [wheel, count, length] = new Uint32Array(bytes, offset + 12, 3);
    const pivot = new T.Vector3().fromArray(
      new Float32Array(bytes, offset + 24, 3),
    );
    offset += 36;
    const packed = new Int16Array(bytes, offset, count * 6);
    const positions = new Float32Array(count * 3),
      normals = new Float32Array(count * 3);
    for (let i = 0; i < count; i++)
      for (let axis = 0; axis < 3; axis++) {
        positions[3 * i + axis] = packed[i * 6 + axis] / 10000;
        normals[3 * i + axis] = packed[i * 6 + axis + 3] / 32000;
      }
    offset += count * 12;
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(positions, 3));
    geo.setAttribute("normal", new T.BufferAttribute(normals, 3));
    geo.setIndex(
      new T.BufferAttribute(new Uint32Array(bytes, offset, length), 1),
    );
    geo.computeBoundingSphere();
    offset += length * 4;
    parts.push({ tag, wheel, pivot, geo });
  }
  return parts;
}
const names = ["mazda", "rav4", "escalade"];
const paint = [0x8724b3, 0xf3f4f4, 0x0c0d10];
function lampCover(type) {
  const mat = new T.MeshBasicMaterial({ color: 0xff3026, side: T.DoubleSide });
  mat.customProgramCacheKey = () => "lamp" + type;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 lampPos;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nlampPos=position;",
      );
    shader.fragmentShader =
      "varying vec3 lampPos;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
 vec2 q=vec2(abs(lampPos.x),lampPos.y);
 float ribs=.72+.28*smoothstep(-.6,.18,cos(q.y*405.));
 float brightness=.25+.72*smoothstep(.09,.31,ribs-.55);
 ${
   type === 0
     ? `
 float radius=min(distance(q,vec2(.522,.81)),distance(q,vec2(.691,.801)));
 brightness=.12+.86*(1.-smoothstep(.045,.071,radius));
 brightness+=1.35*(1.-smoothstep(.005,.014,abs(radius-.05)));
 `
     : type === 1
       ? `
 float height=q.y-(q.x-.65)*.32;
 if(abs(height-1.09)<.022) diffuseColor.rgb=vec3(.87,.73,.53);
 brightness*=.65+.74*smoothstep(.24,.87,cos(height*86.));
 `
       : `
 brightness*=.34+.94*smoothstep(-.5,.48,cos(q.y*77.));
 `
 }
 diffuseColor.rgb*=ribs*brightness;
 `,
      );
  };
  return mat;
}
function palette(type) {
  const surface = (color, shininess = 24, specular = 0x303238) =>
    new T.MeshPhongMaterial({ color, shininess, specular, side: T.DoubleSide });
  const glow = (color) =>
    new T.MeshBasicMaterial({ color, side: T.DoubleSide });
  const glass = finishMaterial(0x0d1924, true);
  glass.transparent = true;
  glass.opacity = 0.58;
  glass.depthWrite = false;
  glass.side = T.FrontSide;
  const lens = surface(0xeeeae0);
  lens.transparent = true;
  lens.opacity = 0.33;
  lens.depthWrite = false;
  return {
    body: finishMaterial(paint[type]),
    rim: surface(0x9a9da2, 45, 0xffffff),
    metal: finishMaterial(0xbac0c9),
    glass,
    seat: surface(0x292628),
    rubber: surface(0x121419, 12, 0x090909),
    trim: surface(0x202127),
    black: surface(0x0b0b0d),
    red: lampCover(type),
    tail: glow(0xa5040c),
    lamp: glow(0xffedd0),
    lens,
    plate: surface(0xdfe3e6),
    amber: glow(0xff821d),
    mirror: surface(0x616879),
  };
}
export async function installModel(g, type) {
  if (!library.has(type))
    library.set(
      type,
      document.body.hasAttribute("data-local-models")
        ? decode(names[type]).catch(() => bodyParts(T, type))
        : Promise.resolve(bodyParts(T, type)),
    );
  const parts = await library.get(type);
  const mats = palette(type),
    wheels = new Map();
  const content = new T.Group();
  for (const { wheel, pivot, geo, tag } of parts) {
    if (wheel && !wheels.has(wheel)) {
      const node = new T.Group();
      node.position.copy(pivot);
      wheels.set(wheel, node);
      content.add(node);
    }
    const obj = new T.Mesh(geo, mats[tag] || mats.trim);
    obj.name = tag;
    (wheel ? wheels.get(wheel) : content).add(obj);
  }
  const [x, y, z] = [
    [0.598, 0.81, 1.97],
    [0.711, 1.15, 2.03],
    [0.883, 1.06, 2.538],
  ][type];
  const local = document.body.hasAttribute("data-local-models");
  const lights = [];
  for (const sign of [-1, 1]) {
    const light = new T.Object3D();
    light.position.set(x * sign, y, local ? z : [2.16, 2.12, 2.62][type]);
    content.add(light);
    lights.push(light);
  }
  if (type === 0) {
    decal(
      content,
      0,
      0.413,
      local ? 2.191 : 2.13,
      0.376,
      0.105,
      label("M 306 BK", "#11141a", "#fcfaf2", 65),
    );
    decal(content, 0, 0.843, local ? 2.099 : 2.089, 0.121, 0.084, badge(0));
    decal(
      content,
      -0.372,
      0.685,
      local ? 2.075 : 2.092,
      0.235,
      0.055,
      label("mazda3", "#e3e8ed", "", 60),
    );
  }
  if (type === 1) {
    decal(
      content,
      0,
      0.516,
      2.161,
      0.465,
      0.118,
      label("T 410 XA", "#161922", "#f4f5f5", 58),
    );
    decal(
      content,
      -0.375,
      1.023,
      local ? 2.125 : 2.096,
      0.252,
      0.058,
      label("RAV4", "#242631", "", 65),
    );
  }
  if (type === 2) {
    decal(content, 0, 0.97, local ? 2.598 : 2.604, 0.194, 0.14, badge(2));
    decal(
      content,
      0,
      0.517,
      local ? 2.682 : 2.64,
      0.504,
      0.121,
      label("C 888 ES", "#131418", "#fbfbf7", 60),
    );
  }
  if (!local && type === 1)
    decal(content, 0.11, 1.021, 2.331, 0.24, 0.14, badge(1));
  g.wheels = [...wheels.values()];
  g.lights = lights;
  g.rear = mats.red;
  g.shell = content;
  g.add(content);
}
// Keep the imported doors, trim and passenger compartment when looking
// sideways. The interactive dashboard replaces the fixed instrument cluster.
export function interiorSides(type) {
  const sides = new T.Group();
  library.get(type).then((parts) => {
    const mats = palette(type);
    const eye = [1.2, 1.48, 1.48][type];
    for (const { tag, geo, wheel } of parts) {
      if (
        wheel ||
        !["seat", "black", "trim", "body", "glass", "mirror"].includes(tag)
      )
        continue;
      const a = geo.attributes.position,
        faces = geo.index.array,
        indices = [];
      for (let i = 0; i < faces.length; i += 3) {
        const id = faces[i];
        if (
          a.getZ(id) < -1.12 ||
          a.getY(id) < eye - 0.59 ||
          a.getY(id) > eye + 0.32
        )
          continue;
        if (a.getX(id) > -0.69 && a.getX(id) < 0.44) continue;
        indices.push(id, faces[i + 1], faces[i + 2]);
      }
      if (!indices.length) continue;
      const section = new T.BufferGeometry();
      section.setAttribute("position", a);
      section.setAttribute("normal", geo.attributes.normal);
      section.setIndex(indices);
      const m = new T.Mesh(section, mats[tag]);
      m.position.set(0.32, -eye, 0.15);
      sides.add(m);
    }
  });
  return sides;
}
