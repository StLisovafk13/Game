import { driver, drive } from "./race.js";

export function newCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (n) => alphabet[n % 32],
  ).join("");
}

// One simulation shared by the LAN server and the host browser on Pages.
export class Room {
  constructor(code, { mode, size }) {
    this.code = code;
    this.size = [2, 3, 4].includes(size) ? size : 2;
    this.mode = mode === "rally" ? mode : "sprint";
    this.seed = this.mode === "rally" ? Math.random() * 6 : 0;
    this.members = [];
    this.phase = "lobby";
    this.round = this.count = this.tick = this.serial = this.debt = 0;
    this.last = performance.now();
  }
  broadcast() {
    const packet = JSON.stringify({
      code: this.code,
      size: this.size,
      mode: this.mode,
      seed: this.seed,
      phase: this.phase,
      round: this.round,
      count: this.count,
      players: this.members.map((c) => c.p),
    });
    for (const c of this.members) c.write(packet);
  }
  add(c, m) {
    if (this.phase !== "lobby" || this.members.length >= this.size)
      return false;
    const id = ++this.serial;
    const name = String(m.name || "")
      .replace(/[\x00-\x1f\u202a-\u202e]/g, "")
      .trim()
      .slice(0, 14);
    c.p = driver(
      id,
      name || "Пилот " + id,
      [0, 1, 2, 3].includes(m.car) ? m.car : 0,
    );
    c.p.ready = false;
    for (const a of this.members) a.p.ready = false;
    this.members.push(c);
    c.write(JSON.stringify({ id }));
    this.broadcast();
    return true;
  }
  remove(c) {
    if (!this.members.includes(c)) return;
    this.members = this.members.filter((a) => a !== c);
    if (this.count > 0) this.lobby();
    else this.broadcast();
  }
  lobby() {
    this.phase = "lobby";
    this.count = 0;
    for (const c of this.members) c.p.ready = false;
    this.broadcast();
  }
  message(c, m) {
    if (!m || !this.members.includes(c)) return;
    const host = c === this.members[0];
    if (this.phase === "done" && host && m.rematch) return this.lobby();
    if (this.phase === "lobby") {
      if (typeof m.ready === "boolean") {
        c.p.ready = m.ready;
        this.broadcast();
      }
      if (
        !host ||
        !m.start ||
        this.members.length !== this.size ||
        !this.members.every((a) => a.p.ready)
      )
        return;
      this.round++;
      this.count = 3;
      this.phase = "running";
      this.last = performance.now();
      this.debt = 0;
      this.members.forEach((a, i) => {
        a.keys = 0;
        a.p = driver(
          a.p.id,
          a.p.name,
          a.p.car,
          (i - (this.size - 1) / 2) * 2.5,
        );
      });
      this.broadcast();
    } else if (this.phase === "running") {
      if (m.leaveRace && !c.p.status) {
        c.p.status = "Сход";
        c.p.v = 0;
      } else if (Number.isInteger(m.keys)) {
        c.keys = m.keys & 31;
        if (Number.isSafeInteger(m.seq)) c.p.ack = m.seq;
      }
    }
  }
  advance(now = performance.now()) {
    if (this.phase !== "running") return;
    this.debt += Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    while (this.debt >= 1 / 60 && this.phase === "running") {
      this.debt -= 1 / 60;
      this.count = Math.max(0, this.count - 1 / 60);
      if (!this.count)
        for (const c of this.members) {
          if (!c.p.time) c.p.time = 0.00001;
          drive(c.p, c.keys, 1 / 60, this.mode, this.seed);
        }
      if (this.members.every((c) => c.p.status)) this.phase = "done";
      if (++this.tick % 3 === 0 || this.phase === "done") this.broadcast();
    }
  }
}
