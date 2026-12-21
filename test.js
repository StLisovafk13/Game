import { existsSync } from "node:fs";
import * as T from "three";
import { bodyParts } from "./public/body.js";
import { Room } from "./public/room.js";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import WebSocket from "ws";
import { driver, drive, finish } from "./public/race.js";
for (let car = 0; car < 4; car++) {
  const p = driver(1, "Test", car);
  const step = (keys, mode = "sprint") => drive(p, keys, 1 / 60, mode, 0);
  step(0);
  assert.equal(p.time, 0);
  for (let i = 0; i < 14000 && !p.status; i++) {
    const error = p.x + 0.28 * p.side;
    step((p.v < 19 ? 1 : 0) | (error > 0.25 ? 4 : error < -0.25 ? 8 : 0));
  }
  assert.equal(p.status, "Финиш");
  assert.equal(p.s, finish);
  console.log("Finish", car, p.time);
  Object.assign(p, driver(1, "Test", car));
  for (let i = 0; i < 150; i++) step(1);
  const v = p.v;
  step(2);
  assert(p.v < v);
  step(16);
  assert(p.brake);
  for (let i = 0; i < 500; i++) step(9, "rally");
  assert.equal(p.status, "Удар в дерево");
}
// Repeat an identical turn with and without the handbrake.
for (let car = 0; car < 3; car++) {
  const turn = (hand) => {
    const p = driver(1, "Slip", car);
    p.v = 21;
    p.time = 0.1;
    const move = (keys, n) => {
      for (let i = 0; i < n; i++) drive(p, keys, 1 / 60, "sprint", 0);
    };
    move(hand ? 24 : 8, 23);
    const yaw = p.angle;
    if (hand) assert(p.slip > 0.85);
    move(4, 14);
    move(0, 90);
    assert(
      !p.status &&
        Math.abs(p.side) < 0.1 &&
        p.slip < 0.02 &&
        Math.abs(p.angle) < 0.01,
    );
    return yaw;
  };
  assert(turn(true) > turn(false) * 1.5);
}
console.log("Slide and recovery OK");
for (let i = 0; i < 3; i++) {
  const parts = bodyParts(T, i);
  assert.equal(
    new Set(parts.filter((p) => p.wheel).map((p) => p.wheel)).size,
    4,
  );
  for (const p of parts) {
    assert(p.geo.attributes.position.array.every(Number.isFinite));
    assert(p.geo.index.array.every((k) => k < p.geo.attributes.position.count));
  }
}
const four = new Room("FROST4", { size: 4 });
const members = Array.from({ length: 4 }, () => ({ write() {} }));
for (const c of members) {
  assert(four.add(c, {}));
  four.message(c, { ready: true });
  four.message(members[0], { start: true });
  assert.equal(four.phase, "lobby");
}
for (const c of members) four.message(c, { ready: true });
four.message(members[2], { start: true });
assert.equal(four.phase, "lobby");
four.message(members[0], { start: true });
assert.equal(four.phase, "running");
assert.equal(new Set(members.map((c) => c.p.x)).size, 4);
four.remove(members[1]);
assert.equal(four.phase, "lobby");
assert(four.members.every((c) => !c.p.ready));
console.log("Public models, four drivers and countdown cancellation OK");
const server = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, PORT: "0" },
});
const deadline = setTimeout(() => {
  server.kill();
  throw Error("Timeout");
}, 25000);
try {
  const url = String((await once(server.stdout, "data"))[0])
    .trim()
    .replace("http://localhost", "ws://127.0.0.1");
  // Check the actual served files after HTTP decompression, including the
  // wheel pivots and interior material tags used by the renderer.
  for (const model of ["mazda", "rav4", "escalade"]) {
    if (!existsSync("public/" + model + ".mesh")) continue;
    const response = await fetch(
      url.replace("ws:", "http:") + "/" + model + ".mesh",
    );
    assert.equal(response.status, 200);
    const file = Buffer.from(await response.arrayBuffer());
    const wheels = new Set(),
      tags = new Set();
    let offset = 0;
    while (offset < file.length) {
      const tag = file.toString("ascii", offset, offset + 12).split("\0")[0];
      tags.add(tag);
      const wheel = file.readUInt32LE(offset + 12);
      if (wheel) wheels.add(wheel);
      const count = file.readUInt32LE(offset + 16),
        length = file.readUInt32LE(offset + 20);
      assert.equal(length % 3, 0);
      offset += 36 + count * 12;
      for (let j = 0; j < length; j++, offset += 4)
        assert(file.readUInt32LE(offset) < count);
    }
    assert.equal(offset, file.length);
    assert.equal(wheels.size, 4);
    assert(["body", "seat", "red", "glass"].every((tag) => tags.has(tag)));
    console.log(model, "mesh OK");
  }
  function client() {
    const ws = new WebSocket(url);
    const wait = (fn) =>
      new Promise((resolve) => {
        function handle(data) {
          const packet = JSON.parse(data);
          if (fn(packet)) {
            ws.off("message", handle);
            resolve(packet);
          }
        }
        ws.on("message", handle);
      });
    return {
      wait,
      ready: once(ws, "open"),
      send: (m) => ws.send(JSON.stringify(m)),
    };
  }
  const a = client(),
    b = client();
  await Promise.all([a.ready, b.ready]);
  a.send({ create: true, car: 0, name: "One", mode: "rally" });
  const { code } = await a.wait((m) => m.code);
  b.send({ code, car: 3, name: "Two" });
  const lobby = await b.wait((m) => m.players?.length === 2);
  assert.equal(lobby.players[1].car, 3);
  async function ready() {
    const both = b.wait(
      (m) => m.phase === "lobby" && m.players.every((p) => p.ready),
    );
    a.send({ ready: true });
    b.send({ ready: true });
    await both;
    a.send({ start: true });
  }
  await ready();
  await b.wait((m) => m.phase === "running");
  a.send({ keys: 9 });
  b.send({ keys: 5 });
  const pair = await Promise.all(
    [a, b].map((c) => c.wait((m) => m.players.every((p) => p.s > 1))),
  );
  for (const m of pair) {
    assert.equal(m.seed, lobby.seed);
    assert(m.players[0].side > 0 && m.players[1].side < 0);
  }
  const results = await Promise.all(
    [a, b].map((c) => c.wait((m) => m.phase === "done")),
  );
  assert.deepEqual(results[0], results[1]);
  assert(results[0].players.every((p) => p.status === "Удар в дерево"));
  a.send({ rematch: true });
  await b.wait((m) => m.phase === "lobby" && m.players.every((p) => !p.ready));
  await ready();
  const rematch = await b.wait((m) => m.round === 2);
  assert(rematch.players.every((p) => p.s === 0 && !p.status));
  console.log("Two clients OK", code);
} finally {
  clearTimeout(deadline);
  server.kill();
}
