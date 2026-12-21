import * as T from "./three.module.js";
export function paintMap(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  draw(ctx, w, h);
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function decal(group, x, y, z, width, height, map) {
  const obj = new T.Mesh(
    new T.PlaneGeometry(width, height),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
  obj.position.set(x, y, z);
  group.add(obj);
  return obj;
}
export function label(text, color = "#dbe5ee", background = "", size = 44) {
  return paintMap(384, 76, (c, w, h) => {
    if (background) {
      c.fillStyle = background;
      c.fillRect(0, 0, w, h);
    }
    c.fillStyle = color;
    c.font = "bold " + size + "px Arial";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, w / 2, h / 2, 365);
  });
}
export function badge(type) {
  return paintMap(256, 180, (c) => {
    const silver = c.createLinearGradient(0, 0, 0, 180);
    ["#fff", "#8b9aaf", "#fff", "#788490", "#eee"].forEach((v, i) =>
      silver.addColorStop(i / 4, v),
    );
    c.strokeStyle = silver;
    c.lineWidth = 13;
    c.lineJoin = "round";
    c.lineCap = "round";
    const oval = (x, y, w, h) => {
      c.beginPath();
      c.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
      c.stroke();
    };
    if (type === 0) {
      oval(128, 90, 109, 76);
      c.beginPath();
      c.moveTo(21, 65);
      c.bezierCurveTo(100, 69, 112, 93, 128, 123);
      c.bezierCurveTo(143, 93, 160, 69, 235, 65);
      c.stroke();
    } else if (type === 1) {
      oval(128, 90, 111, 69);
      oval(128, 89, 29, 67);
      oval(128, 54, 78, 28);
    } else {
      c.beginPath();
      c.moveTo(12, 26);
      c.lineTo(244, 26);
      c.lineTo(219, 123);
      c.lineTo(128, 163);
      c.lineTo(37, 123);
      c.closePath();
      c.stroke();
      c.clip();
      c.fillStyle = "#111826";
      c.fillRect(0, 0, 256, 180);
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 2; j++) {
          c.fillStyle = ["#ffc557", "#bb1421", "#eee", "#24599c", "#ffc557"][
            (i + j * 3) % 5
          ];
          c.fillRect(21 + 110 * j, 39 + i * 24, 102, 17);
        }
    }
  });
}
// Painted winter skyline for stable reflections on the curved glass and body.
const reflection = paintMap(1024, 512, (c, w, h) => {
  const sky = c.createLinearGradient(0, 0, 0, h);
  ["#081120", "#244672", "#c1dcff", "#43536c", "#93b4dc", "#fff"].forEach(
    (v, i) => sky.addColorStop(i / 5, v),
  );
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 200; i++) {
    const x = Math.random() * w,
      y = 115 + Math.random() * 132;
    c.fillStyle = i % 4 ? "#0f2133" : "#193657";
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - 19, 270);
    c.lineTo(x + 19, 270);
    c.fill();
  }
  for (let i = 0; i < 6; i++) {
    c.fillStyle = "#fff6dc";
    c.fillRect(110 + i * 168, 184, 18, 6);
  }
});
reflection.mapping = T.EquirectangularReflectionMapping;
export function finishMaterial(color, glass = false) {
  return new T.MeshStandardMaterial({
    color,
    roughness: glass ? 0.11 : 0.23,
    metalness: glass ? 0.38 : 0.43,
    envMap: reflection,
    envMapIntensity: glass ? 2.5 : 1.45,
    side: T.DoubleSide,
  });
}
