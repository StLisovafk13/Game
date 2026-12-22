import { Room, newCode } from "./room.js?v=3";

// The static build injects PeerJS. LAN sessions use the Node WebSocket endpoint.
export function online(hello) {
  if (!document.querySelector("#peer-lib"))
    return new WebSocket(
      (location.protocol === "https:" ? "wss://" : "ws://") + location.host,
    );
  const code = hello.create ? newCode() : hello.code;
  const address = "arctic-rally-1-" + code;
  let peer,
    channel,
    room,
    timer,
    closed = false;
  let backup = false,
    deadline;
  function fallback() {
    if (closed || backup) return;
    backup = true;
    clearTimeout(timeout);
    peer?.destroy();
    deadline = setTimeout(() => close("Нет ответа резервного канала."), 22000);
    import("./relay.js?v=3")
      .then((m) => m.relay(ws, hello, receive, close))
      .catch(() => close("Не удалось загрузить резервный канал."));
  }
  const timeout = setTimeout(
    () =>
      hello.create
        ? fallback()
        : close(
            "Не удалось установить WebRTC-соединение. Проверьте код и доступ к сети.",
          ),
    hello.create ? 7000 : 22000,
  );
  const ws = {
    readyState: 0,
    send(data) {
      if (room) room.message(local, JSON.parse(data));
      else if (channel?.open) channel.send(data);
    },
    close: () => close("Вы покинули комнату."),
  };
  function close(reason) {
    if (closed) return;
    closed = true;
    ws.readyState = 3;
    clearTimeout(timeout);
    clearTimeout(deadline);
    ws.stopRelay?.();
    clearInterval(timer);
    peer?.destroy();
    ws.onclose?.({ reason });
  }
  function receive(data) {
    if (closed || typeof data !== "string" || data.length > 8000) return;
    try {
      const m = JSON.parse(data);
      if (m.refused) return close("Все места заняты или гонка уже началась.");
      if (!Number.isInteger(m.id)) {
        if (
          !Array.isArray(m.players) ||
          !m.players.length ||
          m.players.length > 4 ||
          (!hello.create && m.code !== code) ||
          ![2, 3, 4].includes(m.size) ||
          !m.players.every(
            (p) =>
              Number.isInteger(p.id) &&
              [0, 1, 2, 3].includes(p.car) &&
              typeof p.name === "string" &&
              ["x", "s", "v", "angle", "time", "slip", "steer"].every((k) =>
                Number.isFinite(p[k]),
              ),
          )
        )
          throw Error();
      }
      clearTimeout(timeout);
      clearTimeout(deadline);
    } catch {
      return close("Ошибка данных комнаты.");
    }
    ws.onmessage?.({ data });
  }
  const local = { write: receive };
  function accept(conn) {
    if (!room) return conn.close();
    const pending = setTimeout(() => conn.close(), 12000);
    const guest = {
      write: (packet) => {
        if (conn.open && conn.dataChannel.bufferedAmount < 64000)
          conn.send(packet);
      },
    };
    conn.on("data", (data) => {
      if (typeof data !== "string" || data.length > 1024) return;
      let msg;
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      if (!msg) return;
      if (guest.p) return room.message(guest, msg);
      clearTimeout(pending);
      if (msg.code !== code || !room.add(guest, msg)) {
        conn.send(JSON.stringify({ refused: true }));
        setTimeout(() => conn.close(), 400);
      }
    });
    const leave = () => {
      clearTimeout(pending);
      room.remove(guest);
    };
    conn.on("close", leave);
    conn.on("error", leave);
  }
  queueMicrotask(() => {
    if (closed) return;
    if (
      hello.backup ||
      (!hello.create && code.length === 19) ||
      (hello.create && (!window.Peer || !window.RTCPeerConnection))
    )
      return fallback();
    if (!window.Peer)
      return close("Библиотека WebRTC не загружена. Обновите страницу.");
    try {
      peer = new window.Peer(
        hello.create ? address : "racer-" + crypto.randomUUID(),
        { secure: true },
      );
    } catch {
      return hello.create
        ? fallback()
        : close(
            "Браузер не поддерживает WebRTC. Попросите ведущего создать комнату без PeerJS.",
          );
    }
    peer.on("error", (err) => {
      if (backup || closed) return;
      if (hello.create && !room) return fallback();
      if (
        hello.create &&
        room &&
        ["webrtc", "peer-unavailable"].includes(err.type)
      )
        return;
      close(
        err.type === "peer-unavailable"
          ? "Комната не найдена. Проверьте код."
          : "Ошибка PeerJS (" +
              err.type +
              "). Попросите ведущего создать комнату без PeerJS.",
      );
    });
    peer.on("disconnected", () => {
      if (!backup && !closed && !peer.destroyed) peer.reconnect();
    });
    peer.on("connection", accept);
    peer.on("open", () => {
      if (backup || ws.readyState !== 0) return;
      if (hello.create) {
        ws.readyState = 1;
        room = new Room(code, hello);
        room.add(local, hello);
        timer = setInterval(() => room.advance(), 10);
      } else if (!channel) {
        channel = peer.connect(address, {
          reliable: true,
          serialization: "json",
        });
        channel.on("open", () => {
          ws.readyState = 1;
          ws.onopen?.();
        });
        channel.on("data", receive);
        channel.on("close", () =>
          close("Ведущий отключился или закрыл комнату."),
        );
        channel.on("error", () => close("Связь с ведущим потеряна."));
      }
    });
  });
  return ws;
}
