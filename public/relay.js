import { Room, newCode } from "./room.js?v=3";

// Relay rooms have a longer invitation. Only the hash goes into the public topic.
export async function relay(ws, hello, receive, close) {
  const { default: mqtt } = await import("./mqtt.esm.js");
  const enc = new TextEncoder(),
    dec = new TextDecoder();
  const secret = hello.create
    ? newCode() + newCode() + newCode()
    : hello.code.slice(1);
  const hash = async (prefix) =>
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", enc.encode(prefix + secret)),
    );
  const topic =
    "arctic-rally/v2/" +
    Array.from(await hash("topic"), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
  const key = await crypto.subtle.importKey(
    "raw",
    await hash("game"),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  const id = crypto.randomUUID(),
    members = new Map();
  let client,
    room,
    timer,
    last = Date.now(),
    seq = 0,
    seen = -1,
    joined = false;
  let outgoing = Promise.resolve(),
    incoming = Promise.resolve();
  const host = hello.create;
  const endpoints = {
    E: "wss://broker.emqx.io:8084/mqtt",
    H: "wss://broker.hivemq.com:8884/mqtt",
  };
  const stop = () => {
    clearInterval(timer);
    client?.end(true);
  };
  ws.stopRelay = stop;
  if (ws.readyState === 3) return;
  function send(msg) {
    if (!client?.connected) return;
    const data = enc.encode(JSON.stringify({ ...msg, from: id, seq: seq++ }));
    outgoing = outgoing
      .then(async () => {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const body = new Uint8Array(
          await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data),
        );
        if (client.connected)
          client.publish(
            topic + (host ? "/down" : "/up"),
            new Uint8Array([...iv, ...body]),
          );
      })
      .catch(() => close("Ошибка резервного канала."));
  }
  function handle(m) {
    last = Date.now();
    if (!host) {
      if (m.seq <= seen || (m.to && m.to !== id)) return;
      seen = m.seq;
      if (m.refused) return close("Комната заполнена или заезд уже начался.");
      if (m.id) {
        joined = true;
        receive(JSON.stringify({ id: m.id }));
      }
      if (joined && m.state) receive(m.state);
      return;
    }
    let c = members.get(m.from);
    if (!c) {
      if (!m.join) return;
      c = { write: () => {}, last, seq: -1 };
      if (!room.add(c, m.join)) return send({ to: m.from, refused: true });
      members.set(m.from, c);
    }
    if (m.seq <= c.seq) return;
    c.last = last;
    c.seq = m.seq;
    if (m.join) {
      send({ to: m.from, id: c.p.id });
      room.broadcast();
    }
    if (m.input) room.message(c, m.input);
  }
  function start(prefix) {
    const link = (client = mqtt.connect(endpoints[prefix], {
      connectTimeout: 5500,
      reconnectPeriod: 0,
      keepalive: 15,
    }));
    let active = false;
    function failed() {
      if (link !== client || ws.readyState === 3) return;
      client = null;
      link.end(true);
      if (host && !active && prefix === "E") return start("H");
      close("Резервный канал недоступен. Проверьте доступ к WebSocket.");
    }
    link.on("error", failed);
    link.on("close", failed);
    link.on("message", (_, bytes) => {
      if (bytes.length > 9000) return;
      incoming = incoming
        .then(async () => {
          const plain = await crypto.subtle.decrypt(
            { name: "AES-GCM", iv: bytes.subarray(0, 12) },
            key,
            bytes.subarray(12),
          );
          if (ws.readyState !== 3) handle(JSON.parse(dec.decode(plain)));
        })
        .catch(() => {});
    });
    link.on("connect", () =>
      link.subscribe(topic + (host ? "/up" : "/down"), (err, grants) => {
        if (link !== client || ws.readyState === 3) return;
        if (err || grants[0]?.qos === 128) return failed();
        active = true;
        ws.readyState = 1;
        last = Date.now();
        let beat = 0;
        if (host) {
          room = new Room(prefix + secret, hello);
          ws.send = (data) => room.message(local, JSON.parse(data));
          const local = {
            write: (state) => {
              receive(state);
              if (members.size) send({ state });
            },
          };
          room.add(local, hello);
        } else ws.send = (data) => send({ input: JSON.parse(data) });
        timer = setInterval(
          () => {
            if (host) room.advance();
            const now = Date.now();
            if (now - beat < 1500) return;
            beat = now;
            if (host) {
              for (const [k, c] of members)
                if (now - c.last > 12000) {
                  members.delete(k);
                  room.remove(c);
                }
              if (members.size && room.phase !== "running")
                send({ heartbeat: true });
            } else if (now - last > 12000)
              close("Ведущий не отвечает. Проверьте приглашение.");
            else send(joined ? {} : { join: hello });
          },
          host ? 15 : 200,
        );
      }),
    );
  }
  start(host ? "E" : hello.code[0]);
}
