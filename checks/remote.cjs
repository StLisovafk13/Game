const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const host = !process.env.INVITE;
const base = "https://stlisovafk13.github.io/Game/?v=31";
const url = process.env.INVITE || base;
const method = process.argv[2];
const click = (p, name) =>
  p
    .getByRole("button", { name, exact: true })
    .click({ timeout: 40000, force: true });
(async () => {
  if (!host)
    assert(
      /^https:\/\/stlisovafk13\.github\.io\/Game\/\?v=31#room=(?:[A-Z2-9]{6}|[EH][A-Z2-9]{18})$/.test(
        url,
      ),
    );
  const b = await chromium.launch({
    channel: "chrome",
    args: [
      "--enable-unsafe-swiftshader",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
    ],
  });
  const p = await b.newPage({
    deviceScaleFactor: 0.32,
    viewport: { width: 960, height: 600 },
  });
  p.on("pageerror", (e) => console.log(e.message));
  try {
    await p.goto(url);
    assert(await p.locator('script[src="app.js?v=3"]').count());
    // Compare egress network prefixes without logging addresses.
    try {
      const res = await p.request.get("https://api.ipify.org", {
        timeout: 5000,
      });
      const addr = (await res.text()).trim();
      if (/^([0-9]+\.){3}[0-9]+$/.test(addr))
        console.log(
          "Network group",
          require("node:crypto")
            .createHash("sha256")
            .update(process.env.GITHUB_RUN_ID + addr.split(".").slice(0, 3).join("."))
            .digest("hex")
            .slice(0, 10),
        );
    } catch {}

    await p.selectOption("#quality", ".6", { force: true });
    if (!host) await p.click("#next", { force: true });
    await p.click("#net", { force: true });
    await p.fill("#nick", host ? "Linux" : "Windows");
    if (host) {
      await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      await click(
        p,
        method === "relay" ? "Создать без PeerJS" : "Создать комнату",
      );
      await click(p, "Скопировать приглашение");
      await p.getByText("Ссылка скопирована").waitFor();
      const invite = await p.evaluate(() => navigator.clipboard.readText());
      console.log("Invite length", invite.split("#room=")[1].length);
      fs.writeFileSync(process.argv[3], invite);
      await p
        .getByText("✓ Готов", { exact: true })
        .waitFor({ timeout: 175000 });
      await click(p, "Я готов");
      await click(p, "Начать гонку");
    } else {
      assert.equal(await p.inputValue("#code"), url.split("#room=")[1]);
      await click(p, "Войти по коду");
      await click(p, "Я готов");
    }
    await p.waitForSelector(".rival:visible");
    await p.waitForFunction(
      () => !/^\d$/.test(document.querySelector("#tip").innerText),
    );
    await p.waitForFunction(() =>
      document.querySelector("#tip").textContent.includes("W"),
    );
    const latency = await p.evaluate(async () => {
      const samples = [];
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const speed = () =>
        parseInt(document.querySelector("#speed").textContent);
      const key = (type) =>
        document.body.dispatchEvent(
          new KeyboardEvent(type, { code: "KeyW", bubbles: true }),
        );
      for (let i = 0; i < 4; i++) {
        const v = speed(),
          t = performance.now();
        key("keydown");
        while (speed() <= v && performance.now() - t < 3500) await sleep(10);
        samples.push(Math.round(performance.now() - t));
        await sleep(380);
        key("keyup");
        await sleep(800);
      }
      return samples;
    });
    console.log("Gas to visible speed change in ms", latency);
    const board = await p.innerText("#ranking");
    console.log(board);
    assert.equal((board.match(/· [1-9]\d* м/g) || []).length, 2);
    assert(latency.every((n) => n < 3500));
    await p.waitForTimeout(host ? 14000 : 3500);
    if (host) fs.writeFileSync("success.txt", "ok");
  } finally {
    console.log(await p.locator("dialog:visible").allInnerTexts());
    if (!host) await p.screenshot({ path: "guest.png" });
    await b.close();
  }
})().catch((e) => {
  console.error(e.message.replaceAll(url, "[test]"));
  process.exitCode = 1;
});


