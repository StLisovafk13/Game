import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  writeFile,
} from "node:fs/promises";
await mkdir("dist", { recursive: true });
for (const name of await readdir("public")) {
  if (/^[\w-]+\.(js|css|jpg)$/.test(name))
    await copyFile("public/" + name, "dist/" + name);
}
const html = await readFile("public/index.html", "utf8");
await writeFile(
  "dist/index.html",
  html.replace(
    '<script type="module"',
    '<script id="peer-lib" src="peerjs.min.js"></script>\n    <script type="module"',
  ),
);
for (const [source, name] of [
  ["three/build/three.module.js", "three.module.js"],
  ["three/build/three.core.js", "three.core.js"],
  ["peerjs/dist/peerjs.min.js", "peerjs.min.js"],
  ["@fontsource/oswald/files/oswald-cyrillic-700-normal.woff2", "font.woff2"],
  ...["three", "peerjs", "@fontsource/oswald"].map((pkg) => [
    pkg + "/LICENSE",
    pkg.split("/").pop() + "-license.txt",
  ]),
])
  await copyFile("node_modules/" + source, "dist/" + name);
if ((await readdir("dist")).some((n) => n.endsWith(".mesh")))
  throw Error("Private models in dist");
