import http from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { WebSocketServer } from "ws";
import { Room, newCode } from "./public/room.js";
const localModels = ["mazda", "rav4", "escalade"].every((n) =>
  existsSync("public/" + n + ".mesh"),
);
const server = http.createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  const file =
    path === "/font.woff2"
      ? "node_modules/@fontsource/oswald/files/oswald-cyrillic-700-normal.woff2"
      : path === "/"
        ? "public/index.html"
        : /^\/three(\.core|\.module)\.js$/.test(path)
          ? "node_modules/three/build" + path
          : /^\/[\w-]+\.(js|css|jpg|mesh)$/.test(path)
            ? "public" + path
            : null;
  try {
    if (!file) throw Error();
    const data = await readFile(file);
    if (file.endsWith(".mesh")) {
      res.setHeader("Content-Encoding", "gzip");
      res.setHeader("Content-Type", "application/octet-stream");
      return res.end(data);
    }
    res.setHeader(
      "Content-Type",
      file.endsWith("jpg")
        ? "image/jpeg"
        : (file.endsWith("woff2")
            ? "font/woff2"
            : file.endsWith("js")
              ? "text/javascript"
              : file.endsWith("css")
                ? "text/css"
                : "text/html") + "; charset=utf-8",
    );
    if (localModels && file === "public/index.html")
      return res.end(
        data.toString().replace("<body>", "<body data-local-models>"),
      );
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
});
const rooms = new Map(),
  wss = new WebSocketServer({ server, maxPayload: 1024 });
wss.on("connection", (c) => {
  let room;
  c.write = (packet) => {
    if (c.readyState === 1 && c.bufferedAmount < 64000) c.send(packet);
  };
  c.on("message", (buf) => {
    let m;
    try {
      m = JSON.parse(buf);
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    if (room) return room.message(c, m);
    let code = m.code;
    if (m.create) {
      do {
        code = newCode();
      } while (rooms.has(code));
      rooms.set(code, new Room(code, m));
    }
    const r = rooms.get(code);
    if (!r?.add(c, m)) return c.close(4000, "Комната недоступна или заполнена");
    room = r;
  });
  c.on("close", () => {
    if (!room) return;
    room.remove(c);
    if (!room.members.length) rooms.delete(room.code);
  });
});
setInterval(() => {
  for (const room of rooms.values()) room.advance();
}, 10);
server.listen(Number(process.env.PORT || 8080), "0.0.0.0", () =>
  console.log("http://localhost:" + server.address().port),
);
