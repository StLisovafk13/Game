import { online } from "./online.js?v=3";
import { prepareCars, colors } from "./view.js";
import { road, vehicles, driver, drive, clock, finish } from "./race.js";
import { render, resize } from "./view.js";
const $ = (id) => document.getElementById(id),
  dialog = document.querySelector("dialog");
let mode = "sprint",
  car = 0,
  seed = 0,
  me,
  players,
  first = false,
  wipe = false,
  paused = false,
  menu = true,
  look = 0;
let socket,
  room,
  id,
  round = 0,
  keys = 0,
  targets = [],
  muted = false,
  audio,
  osc,
  gain;
const best = JSON.parse(localStorage.arcticBest || "{}");
function preview() {
  me = driver(0, "", car);
  players = [me];
  $("car").textContent = vehicles[car][0];
  $("model").textContent = "0" + (car + 1) + " / 04   •   ТРАНСПОРТ";
  $("spec").textContent = vehicles[car][1];
  for (const m of ["sprint", "rally"])
    $(m).classList.toggle("selected", mode === m);
  $("goal").textContent =
    mode === "sprint"
      ? "Пройдите 2 500 м за минимальное время."
      : "Едьте как можно дальше без аварий.";
}
preview();
for (const m of ["sprint", "rally"])
  $(m).onclick = () => {
    mode = m;
    preview();
  };
$("next").onclick = () => {
  car = (car + 1) % 4;
  preview();
};
$("prev").onclick = () => {
  car = (car + 3) % 4;
  preview();
};
function sound() {
  if (audio) return audio.resume();
  audio = new AudioContext();
  osc = audio.createOscillator();
  gain = audio.createGain();
  osc.type = "triangle";
  gain.gain.value = 0;
  osc.connect(gain).connect(audio.destination);
  osc.start();
}
$("sound").onclick = () => {
  sound();
  muted = !muted;
  $("sound").textContent = muted ? "×" : "♪";
};
$("full").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
$("quality").onchange = resize;
function modal(title, text, actions) {
  $("settings").hidden = true;
  const p = $("panel");
  p.hidden = false;
  p.innerHTML = "<h2></h2><p></p>";
  p.firstChild.textContent = title;
  p.lastChild.style.whiteSpace = "pre-line";
  p.lastChild.textContent = text;
  for (const [label, fn] of actions) {
    const btn = document.createElement("button");
    btn.textContent = label;
    btn.onclick = fn;
    if (!p.querySelector("button")) btn.className = "primary";
    p.append(btn);
  }
  if (!dialog.open) dialog.showModal();
}
function settings() {
  $("panel").hidden = true;
  $("settings").hidden = false;
  if (!dialog.open) dialog.showModal();
}
$("options").onclick = settings;
$("back").onclick = () => (menu ? dialog.close() : pauseScreen());
$("records").onclick = () =>
  modal(
    "Мои рекорды",
    "Спринт   ·   " +
      (best.sprint ? clock(best.sprint) : "—") +
      "\nБесконечное ралли   ·   " +
      (best.rally ? Math.floor(best.rally) + " м" : "—"),
    [["Закрыть", () => dialog.close()]],
  );
function home() {
  const old = socket;
  socket = room = null;
  old?.close();
  menu = true;
  paused = first = false;
  keys = round = seed = 0;
  look = 0;
  document.body.className = "";
  $("hud").hidden = true;
  dialog.close();
  preview();
}
function begin() {
  pending = [];
  sequence = 0;
  received = 0;
  dialog.close();
  menu = paused = false;
  look = keys = 0;
  document.body.className = "racing";
  $("hud").hidden = false;
  $("event").textContent = mode === "sprint" ? "СПРИНТ" : "∞ РАЛЛИ";
}
function solo() {
  sound();
  me = driver(0, "", car);
  players = [me];
  begin();
}
$("start").onclick = () => {
  seed = mode === "rally" ? Math.random() * 6 : 0;
  solo();
};
function send(data) {
  if (socket?.readyState === 1) socket.send(JSON.stringify(data));
}
// Replay only local commands that the authoritative simulation hasn't received.
// The host alone decides race time, collisions and results.
let pending = [],
  sequence = 0,
  received = 0;
function projection(snapshot, now) {
  const own = snapshot.id === id;
  const start = own && pending.length ? pending[0].at : received;
  const from = Math.max(start, now - (own ? 450 : 150));
  const predicted = { ...snapshot };
  if (!own) {
    const dt = (now - from) / 1000;
    predicted.s +=
      (snapshot.v * dt) / Math.hypot(1, road(snapshot.s, seed).slope);
    predicted.x += snapshot.side * dt;
    return predicted;
  }
  let index = 0;
  for (let at = from; at + 8 < now; at += 1000 / 60) {
    while (index + 1 < pending.length && pending[index + 1].at <= at) index++;
    drive(predicted, pending[index]?.keys ?? keys, 1 / 60, mode, seed);
    if (predicted.status) return snapshot;
  }
  return predicted;
}
function input(n) {
  if (keys !== n) {
    keys = n;
    if (room && !me.status) {
      const seq = ++sequence;
      pending.push({ seq, keys, at: performance.now() });
      if (pending.length > 64) pending.shift();
      send({ keys, seq });
    }
  }
}
function resume() {
  dialog.close();
  paused = false;
}
function pauseScreen() {
  if (me.status) return;
  paused = true;
  input(0);
  modal(
    room ? "Сетевой заезд" : "Пауза",
    room ? "Время в комнате продолжает идти." : vehicles[car][0],
    [
      ["Продолжить", resume],
      ["Настройки", settings],
      room
        ? ["Сойти с трассы", () => send({ leaveRace: true })]
        : ["На старт", solo],
      ["В меню", home],
    ],
  );
}
$("pause").onclick = pauseScreen;
function save() {
  const value = mode === "sprint" ? me.time : me.s;
  if ((mode === "sprint" && me.status !== "Финиш") || me.status === "Сход")
    return false;
  if (
    !best[mode] ||
    (mode === "sprint" ? value < best[mode] : value > best[mode])
  ) {
    best[mode] = value;
    localStorage.arcticBest = JSON.stringify(best);
    return true;
  }
  return false;
}
function rank() {
  return [...players]
    .sort((a, b) => b.s - a.s || a.time - b.time)
    .map(
      (p, i) =>
        i +
        1 +
        ". " +
        p.name +
        "  " +
        (p.status === "Финиш" ? clock(p.time) : Math.floor(p.s) + " м") +
        (p.status && p.status !== "Финиш" ? " ×" : ""),
    )
    .join("\n");
}
function result(record) {
  paused = false;
  input(0);
  const actions = [];
  if (!room) actions.push(["Ещё раз  ·  R", solo]);
  else if (room.phase === "done" && players[0].id === id)
    actions.push(["Реванш", () => send({ rematch: true })]);
  actions.push(["В меню", home]);
  modal(
    me.status,
    (record ? "Новый рекорд!\n" : "") +
      Math.floor(me.s) +
      " м   /   " +
      clock(me.time) +
      (room
        ? "\n\n" +
          rank() +
          (room.phase === "running"
            ? "\nОжидаем остальных…"
            : actions.length === 1
              ? "\nЖдём решения ведущего"
              : "")
        : ""),
    actions,
  );
}
$("net").onclick = () => {
  modal("Сетевая игра", "До 4 игроков. Выберите транспорт в главном меню.", [
    ["Создать комнату", () => connect(true)],
    ...(document.querySelector("#peer-lib")
      ? [["Создать без PeerJS", () => connect(true, true)]]
      : []),
    ["Войти по коду", () => connect(false)],
    ["Назад", home],
  ]);
  const p = $("panel").querySelector("p");
  p.insertAdjacentHTML(
    "afterend",
    '<input id="nick" maxlength="14" placeholder="Имя водителя"><label class="capacity">Участников с ведущим <select id="size"><option>2</option><option>3</option><option>4</option></select></label><input id="code" maxlength="19" autocomplete="off" placeholder="Код для входа">',
  );
  $("code").value = invite;
  if (invite) $("nick").focus();
};
const invite =
  /^#room=((?:[A-Z2-9]{6}|[EH][A-Z2-9]{18}))$/i
    .exec(location.hash)?.[1]
    .toUpperCase() || "";
if (invite) {
  $("net").firstChild.textContent = "Войти в " + invite.slice(0, 6) + " ";
  $("goal").textContent = "Выберите транспорт и войдите в комнату.";
}
let record = false;
function lobby(msg) {
  if (!menu) {
    menu = true;
    paused = first = false;
    keys = 0;
    document.body.className = "";
    $("hud").hidden = true;
    preview();
  }
  const list = msg.players,
    host = list[0].id === id,
    self = list.find((p) => p.id === id);
  if (!self) return home();
  const missing = msg.size - list.length,
    all = !missing && list.every((p) => p.ready);
  const hint = missing
    ? "Ждём подключения ещё " + missing + " из " + msg.size
    : all
      ? host
        ? "Все готовы. Можно начинать!"
        : "Все готовы. Ждём старта от ведущего."
      : "Каждый участник должен подтвердить готовность.";
  const actions = [
    [
      self.ready ? "Отменить готовность" : "Я готов",
      () => send({ ready: !self.ready }),
    ],
  ];
  if (host) actions.unshift(["Начать гонку", () => send({ start: true })]);
  actions.push(
    [
      "Скопировать приглашение",
      async (e) => {
        const url = new URL(location.href);
        url.hash = "room=" + msg.code;
        try {
          await navigator.clipboard.writeText(url.href);
          e.target.textContent = "Ссылка скопирована";
        } catch {
          prompt("Ссылка на комнату", url.href);
        }
      },
    ],
    ["Выйти", home],
  );
  modal(
    "Комната " + msg.code,
    (mode === "sprint" ? "Спринт" : "Ралли") +
      "   ·   " +
      list.length +
      " / " +
      msg.size +
      "\n\n" +
      hint,
    actions,
  );
  const panel = $("panel"),
    roster = document.createElement("div");
  roster.className = "roster";
  for (let i = 0; i < msg.size; i++) {
    const p = list[i],
      row = document.createElement("div");
    row.innerHTML = "<i></i><span></span><small></small>";
    row.firstChild.style.background = colors[i];
    row.children[1].textContent = p
      ? p.name + (p.id === id ? " (вы)" : "") + " · " + vehicles[p.car][0]
      : "Свободное место";
    row.lastChild.textContent = p?.ready ? "✓ Готов" : p ? "Ждём" : "···";
    if (p?.ready) row.lastChild.style.color = "#79efbd";
    roster.append(row);
  }
  panel.querySelector("p").before(roster);
  const buttons = panel.querySelectorAll("button");
  if (host) buttons[0].disabled = !all;
  const readyButton = buttons[host ? 1 : 0];
  if (!all) readyButton.className = "primary";
  if (host && !all) buttons[0].className = "";
  readyButton.disabled = true;
  prepareCars(list)
    .then(() => {
      readyButton.disabled = !!missing;
    })
    .catch(() => {
      readyButton.textContent = "Ошибка загрузки машин";
    });
}

function connect(create, backup = false) {
  sound();
  const hello = {
    create,
    backup,
    size: Number($("size").value),
    code: $("code").value.trim().toUpperCase(),
    mode,
    name: $("nick").value.trim(),
    car,
  };
  if (!create && !/^(?:[A-Z2-9]{6}|[EH][A-Z2-9]{18})$/.test(hello.code)) {
    $("code").focus();
    $("code").setCustomValidity("Введите код из приглашения");
    $("code").reportValidity();
    $("code").oninput = () => $("code").setCustomValidity("");
    return;
  }
  const ws = (socket = online(hello));
  modal("Подключение…", "", [["Отмена", home]]);
  ws.onopen = () => {
    if (socket === ws) send(hello);
  };
  ws.onclose = (e) => {
    if (socket !== ws) return;
    home();
    modal("Нет соединения", e.reason || "Сервер недоступен.", [
      ["Закрыть", home],
    ]);
  };
  ws.onmessage = (e) => {
    if (ws !== socket) return;
    const msg = JSON.parse(e.data);
    if (msg.id) {
      id = msg.id;
      return;
    }
    const wasDone = room?.phase === "done",
      before = me.status,
      host = players[0].id;
    room = msg;
    mode = msg.mode;
    seed = msg.seed;
    if (msg.phase === "lobby") return lobby(msg);
    targets = msg.players;
    if (round !== msg.round) {
      round = msg.round;
      record = false;
      players = [];
      begin();
    }
    received = performance.now();
    const ack = targets.find((t) => t.id === id)?.ack || 0;
    pending = pending.filter(
      (cmd) => cmd.seq > ack && cmd.at > received - 1200,
    );
    if (msg.count > 0) pending = [];
    players = targets.map((t) => {
      const p = players.find((a) => a.id === t.id);
      return p && !t.status
        ? { ...t, x: p.x, s: p.s, angle: p.angle }
        : { ...t };
    });
    me = players.find((p) => p.id === id);
    if (
      me.status &&
      (!before || (!wasDone && msg.phase === "done") || host !== players[0].id)
    ) {
      if (!before) record = save();
      result(record);
    }
  };
}
function escape() {
  if (menu) {
    if (dialog.open) home();
    return;
  }
  if (me.status) return;
  if (paused) resume();
  else pauseScreen();
}
dialog.oncancel = (e) => {
  e.preventDefault();
  escape();
};
const map = {
  KeyW: 1,
  ArrowUp: 1,
  KeyS: 2,
  ArrowDown: 2,
  KeyA: 4,
  ArrowLeft: 4,
  KeyD: 8,
  ArrowRight: 8,
  Space: 16,
};
onkeydown = (e) => {
  const k = e.code;
  if (k === "Escape" && dialog.open) return;
  if (e.target.tagName === "INPUT") return;
  if (!e.repeat) {
    if (k === "KeyM") $("sound").click();
    if (k === "KeyF") $("full").click();
    if (menu && !dialog.open) {
      if (k === "ArrowLeft") $("prev").click();
      if (k === "ArrowRight") $("next").click();
    }
    if (menu) return;
    if (k === "KeyR" && !room) solo();
    if (k === "Escape" || k === "KeyP") {
      e.preventDefault();
      escape();
    }
    if (k === "KeyC") {
      first = !first;
      look = 0;
    }
    if (k === "KeyE") wipe = !wipe;
    if (k === "KeyH") document.body.classList.toggle("clear");
  }
  if (!menu && !paused && !me.status && map[k]) {
    e.preventDefault();
    input(keys | map[k]);
  }
};
onkeyup = (e) => {
  if (map[e.code]) input(keys & ~map[e.code]);
};
onblur = () => {
  input(0);
  look = 0;
  if (!menu && !paused && !me.status && !room) pauseScreen();
};
onpointermove = (e) => {
  if (e.buttons === 1 && !menu && !paused)
    look = Math.max(-1.35, Math.min(1.35, look - e.movementX * 0.006));
};
onpointerup = () => (look = 0);
function hud() {
  document.body.classList.toggle("underway", !!me.time);
  document.body.classList.toggle("inside", first && me.car !== 3);
  document.body.style.setProperty(
    "--wheelSlip",
    Math.round(me.slip * 100) + "%",
  );
  const b = road(me.s, seed),
    v = Math.round(me.v * 3.6);
  $("timer").textContent = clock(me.time);
  $("meters").textContent =
    Math.floor(me.s) + (mode === "sprint" ? " / 2500 м" : " м");
  $("progress").style.setProperty(
    "--p",
    (mode === "sprint" ? me.s / finish : (me.s % 1000) / 1000) * 100 + "%",
  );
  $("speed").innerHTML =
    v +
    "<small>" +
    Math.min(6, 1 + Math.floor(v / 43)) +
    " &nbsp; • &nbsp; КМ/Ч</small>";
  $("note").innerHTML =
    mode === "sprint" && me.s > 2430
      ? "ФИНИШ"
      : "<i>" +
        (b.dir === 1 ? "↱" : "↰") +
        "</i> " +
        (b.next > 1
          ? Math.ceil(b.next) + " м"
          : b.dir === 1
            ? "Вправо"
            : "Влево") +
        "<br>≈ " +
        b.limit +
        " км/ч";
  $("tip").classList.toggle("countdown", room?.count > 0);
  $("tip").textContent =
    room?.count > 0
      ? Math.ceil(room.count)
      : !me.time || (room && !me.v && !me.s)
        ? "W / ↑   Газ"
        : me.deepSnow > 0.25
          ? "Сугроб!"
          : "";
  const board = $("ranking");
  board.replaceChildren();
  if (room)
    [...players]
      .sort((a, b) => b.s - a.s || a.time - b.time)
      .forEach((p, i) => {
        const line = document.createElement("div");
        line.textContent =
          i +
          1 +
          ". " +
          p.name +
          (p === me ? " (вы)" : "") +
          " · " +
          (p.status || Math.floor(p.s) + " м");
        line.style.borderRight = "3px solid " + colors[players.indexOf(p)];
        board.append(line);
      });
}
let last = performance.now(),
  debt = 0,
  update = 0;
function frame(now) {
  const dt = Math.min(0.2, (now - last) / 1000);
  last = now;
  if (!menu) {
    if (room) {
      players.forEach((p, i) => {
        if (p.status) return;
        const snapshot = targets[i];
        const target =
          room.count > 0 ? snapshot : projection(snapshot, performance.now());
        for (const key of ["v", "steer", "slip", "brake"]) p[key] = target[key];
        for (const key of ["s", "x", "angle"])
          p[key] += (target[key] - p[key]) * (1 - Math.exp(-dt * 26));
      });
    } else if (!paused && !me.status) {
      debt += dt;
      while (debt >= 1 / 60) {
        drive(me, keys, 1 / 60, mode, seed);
        debt -= 1 / 60;
      }
      if (me.status) result(save());
    }
    if (now > update) {
      hud();
      update = now + (room ? 16 : 50);
    }
  }
  if (audio) {
    gain.gain.setTargetAtTime(
      menu || paused || muted || me.status ? 0 : 0.07,
      audio.currentTime,
      0.04,
    );
    osc.frequency.setTargetAtTime(
      47 + me.v * 2 + (me.v % 12) * 5,
      audio.currentTime,
      0.05,
    );
  }
  render(players, me, menu, first, seed, mode, dt, wipe, look);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
