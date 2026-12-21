// Original parametric cars for public distribution. The positive z axis points aft.
// Bake primitive transforms into one indexed geometry per surface and wheel.
export function bodyParts(T, type) {
  const [w, h, end, axle, r, waist] = [
    [0.875, 1.46, 2.12, 1.32, 0.316, 0.94],
    [0.91, 1.71, 2.1, 1.34, 0.365, 1.12],
    [1.005, 1.88, 2.6, 1.63, 0.41, 1.21],
  ][type];
  const suv = type === 1,
    truck = type === 2,
    compact = !type;
  const groups = new Map(),
    origin = new T.Vector3();
  let wheel = 0,
    pivot = origin;
  const add = (tag, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    geo.rotateX(rx);
    geo.rotateY(ry);
    geo.rotateZ(rz);
    geo.translate(x, y, z);
    const key = tag + wheel;
    if (!groups.has(key))
      groups.set(key, {
        tag,
        wheel,
        pivot,
        positions: [],
        normals: [],
        faces: [],
      });
    const g = groups.get(key),
      base = g.positions.length / 3;
    g.positions.push(...geo.attributes.position.array);
    g.normals.push(...geo.attributes.normal.array);
    for (const i of geo.index.array) g.faces.push(base + i);
  };
  const box = (tag, x, y, z, a, b, c, ...rot) =>
    add(tag, new T.BoxGeometry(a, b, c), x, y, z, ...rot);
  const disc = (tag, x, y, z, radius, d, side = false) =>
    add(
      tag,
      new T.CylinderGeometry(radius, radius, d, 40),
      x,
      y,
      z,
      side ? 0 : Math.PI / 2,
      0,
      side ? Math.PI / 2 : 0,
    );
  const tube = (tag, x, y, z, a, b, side = false) =>
    add(
      tag,
      new T.TorusGeometry(a, b, 10, 40),
      x,
      y,
      z,
      0,
      side ? Math.PI / 2 : 0,
    );
  const bar = (tag, a, b, radius) => {
    const p = new T.Vector3(...a),
      q = new T.Vector3(...b),
      dir = q.clone().sub(p);
    const geo = new T.CylinderGeometry(radius, radius, dir.length(), 10);
    geo.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        dir.normalize(),
      ),
    );
    add(tag, geo, ...p.lerp(q, 0.5).toArray());
  };
  // Rounded horizontal sections, ordered from the road to the roof.
  function loft(tag, rows) {
    const v = [],
      f = [],
      n = 32;
    for (const [y, width, front, back, radius] of rows) {
      for (let i = 0; i < n; i++) {
        const angle = ((Math.floor(i / 8) + (i % 8) / 7) * Math.PI) / 2;
        const x =
          (i < 8 || i >= 24 ? 1 : -1) * (width - radius) +
          radius * Math.cos(angle);
        v.push(
          x,
          y,
          (i < 16 ? back - radius : front + radius) + radius * Math.sin(angle),
        );
      }
    }
    for (let i = n; i < v.length / 3; i++) {
      const j = i % n === n - 1 ? i + 1 - n : i + 1;
      f.push(i - n, i, j, j, j - n, i - n);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
    g.setIndex(f);
    g.computeVertexNormals();
    add(tag, g);
  }
  const nose = -end + 0.07,
    tail = end - (compact ? 0.04 : 0.01);
  const base = compact ? 0.17 : 0.24;
  const topFront = compact ? -0.5 : truck ? -0.82 : -0.57,
    topRear = truck ? 1.05 : tail - (compact ? 0.48 : 0.24);
  const fbase = topFront - (compact ? 0.85 : 0.65),
    bbase = truck ? 1.11 : tail - 0.08;
  const roof = w - (compact ? 0.21 : 0.16);
  loft("body", [
    [base, w - 0.09, nose + 0.04, tail - 0.06, 0.22],
    [base + 0.13, w - 0.035, nose - 0.06, tail + 0.04, 0.22],
    [waist - 0.19, w, nose, tail, 0.21],
    [waist - 0.07, w - 0.015, nose + 0.07, tail - 0.01, 0.19],
    [waist, w - 0.05, nose + 0.19, tail - 0.06, 0.16],
  ]);
  loft("glass", [
    [waist - 0.01, w - 0.056, fbase, bbase, 0.155],
    [h - 0.082, roof, topFront, topRear, 0.13],
  ]);
  loft("body", [
    [h - 0.11, roof + 0.025, topFront - 0.04, topRear + 0.04, 0.15],
    [h - 0.035, roof, topFront, topRear, 0.15],
    [h, roof - 0.13, topFront + 0.11, topRear - 0.1, 0.1],
  ]);
  box(
    "body",
    0,
    h - 0.021,
    (topFront + topRear) / 2,
    2 * roof - 0.19,
    0.039,
    topRear - topFront - 0.12,
  );
  box(
    "body",
    0,
    waist - 0.035,
    (tail + nose) / 2,
    2 * w - 0.2,
    0.07,
    tail - nose - 0.36,
  );
  box("black", 0, base + 0.012, 0, 1.62 * w, 0.1, 2 * end - 0.28);
  box("rubber", 0, base + 0.071, tail, 2 * w - 0.29, 0.122, 0.1);
  box("metal", 0, base + 0.14, tail + 0.052, 1.55 * w, 0.019, 0.016);
  box("black", 0, waist - 0.29, nose - 0.026, 1.21 * w, 0.32, 0.055);
  for (let i = 0; i < 6; i++)
    box(
      "metal",
      0,
      waist - 0.41 + i * 0.05,
      nose - 0.059,
      1.17 * w,
      0.013,
      0.012,
    );
  if (!truck) {
    box("body", 0, h - 0.072, topRear + 0.092, roof * 2, 0.055, 0.265, -0.07);
    box("tail", 0, h - 0.09, topRear + 0.229, 0.55, 0.026, 0.009);
    bar(
      "rubber",
      [-0.16, waist + 0.05, bbase + 0.012],
      [0.418, waist + 0.083, bbase - 0.028],
      0.016,
    );
    for (let i = 1; i <= 7; i++) {
      const t = i / 9;
      box(
        "trim",
        0,
        waist + (h - 0.08 - waist) * t,
        bbase + (topRear - bbase) * t + 0.003,
        roof * 1.6,
        0.005,
        0.006,
      );
    }
  } else {
    box("rubber", 0, waist + 0.008, 1.77, 1.74, 0.03, 1.28);
    for (let i = -6; i <= 6; i++)
      box("trim", i * 0.127, waist + 0.026, 1.77, 0.025, 0.014, 1.26);
    box("metal", 0, 0.806, tail + 0.008, 1.62, 0.049, 0.014);
  }
  for (const sign of [-1, 1]) {
    const side = w * sign,
      upper = roof * sign;
    bar(
      "body",
      [side * 0.91, waist, fbase + 0.04],
      [upper, h - 0.06, topFront + 0.053],
      0.055,
    );
    bar(
      "body",
      [side * 0.91, waist, bbase - 0.05],
      [upper, h - 0.06, topRear - 0.065],
      compact ? 0.104 : 0.081,
    );
    for (const z of [0.18, topRear - 0.43])
      bar("black", [side * 0.94, waist, z], [upper, h - 0.076, z], 0.054);
    bar(
      "metal",
      [side * 0.96, waist, fbase + 0.1],
      [side * 0.96, waist, bbase - 0.1],
      0.013,
    );
    if (!compact)
      bar(
        "metal",
        [0.86 * upper, h + 0.018, topFront + 0.14],
        [0.86 * upper, h + 0.018, topRear - 0.09],
        0.027,
      );
    box("trim", side * 0.95, base + 0.04, 0, 0.058, 0.083, axle * 2 - 0.62);
    box(
      "body",
      side * 1.088,
      waist + 0.126,
      fbase + 0.27,
      0.203,
      0.127,
      0.165,
      0,
      sign * 0.21,
    );
    box(
      "mirror",
      side * 1.088,
      waist + 0.126,
      fbase + 0.354,
      0.18,
      0.11,
      0.012,
      0,
      sign * 0.21,
    );
    for (const z of [0.025, axle - 0.42]) {
      box("metal", side, waist - 0.124, z, 0.042, 0.037, 0.174);
      box("trim", side, waist - 0.43, z + 0.146, 0.01, 0.49, 0.009);
    }
    for (const z of [-0.25, 0.68]) {
      box("seat", sign * 0.377, waist - 0.059, z, 0.46, 0.55, 0.144, 0.12);
      box(
        "seat",
        sign * 0.377,
        waist + 0.241,
        z + 0.042,
        0.272,
        0.195,
        0.141,
        0.12,
      );
    }
    box(
      "lamp",
      sign * (w - 0.206),
      waist - 0.193,
      nose,
      0.355,
      0.126,
      0.066,
      0,
      -sign * 0.19,
    );
    disc("lamp", sign * 0.57, base + 0.178, nose - 0.03, 0.049, 0.08);
    disc("metal", sign * 0.55, base, tail, 0.054, 0.2);
    disc("black", sign * 0.55, base, tail + 0.104, 0.043, 0.006);
    if (compact) {
      box(
        "tail",
        sign * 0.613,
        0.809,
        2.075,
        0.401,
        0.172,
        0.081,
        0,
        sign * 0.11,
      );
      for (const x of [0.522, 0.691]) {
        disc("red", x * sign, 0.81, 2.137, 0.078, 0.046);
        tube("metal", x * sign, 0.81, 2.156, 0.08, 0.007);
      }
    } else {
      const y = suv ? 1.133 : 1.054;
      box(
        "red",
        sign * (w - 0.119),
        y,
        tail - 0.026,
        0.161,
        suv ? 0.431 : 0.738,
        0.081,
        0,
        sign * 0.29,
      );
      box(
        "lens",
        sign * (w - 0.119),
        y - 0.09,
        tail + 0.026,
        0.146,
        0.055,
        0.02,
        0,
        sign * 0.29,
      );
    }
    for (const z of [-axle, axle]) {
      disc("black", side * 0.977, r, z, r + 0.046, 0.087, true);
      tube("trim", side * 1.022, r, z, r + 0.028, 0.025, true);
      wheel = 1 + (sign > 0 ? 2 : 0) + (z > 0 ? 1 : 0);
      pivot = new T.Vector3(side * 0.92, r, z);
      disc("rubber", 0, 0, 0, r - 0.037, 0.242, true);
      tube("rubber", sign * 0.052, 0, 0, r - 0.071, 0.071, true);
      const face = sign * 0.131;
      disc("black", face, 0, 0, r * 0.666, 0.015, true);
      tube("metal", face, 0, 0, r * 0.642, 0.017, true);
      for (let j = 0; j < 10; j++) {
        const a = (Math.PI * j) / 5;
        box(
          "rim",
          face * 1.06,
          Math.cos(a) * r * 0.366,
          Math.sin(a) * r * 0.366,
          0.024,
          r * 0.567,
          0.031,
          a,
        );
      }
      disc("metal", face * 1.09, 0, 0, 0.062, 0.037, true);
      wheel = 0;
      pivot = origin;
    }
  }
  if (suv) {
    disc("rubber", 0.11, 1.014, 2.179, 0.375, 0.219);
    disc("body", 0.11, 1.014, 2.302, 0.35, 0.045);
    tube("metal", 0.11, 1.014, 2.322, 0.334, 0.013);
  }
  return Array.from(groups.values(), (g) => {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(g.positions, 3));
    geo.setAttribute("normal", new T.Float32BufferAttribute(g.normals, 3));
    geo.setIndex(g.faces);
    return { geo, tag: g.tag, wheel: g.wheel, pivot: g.pivot };
  });
}
