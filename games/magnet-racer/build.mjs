import { resolve } from "node:path";

const result = await Bun.build({
  entrypoints: [resolve("src", "client.js")],
  outdir: resolve("."),
  naming: "client.js",
  target: "browser",
  format: "esm",
  minify: true,
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  throw new Error("Magnet Racer client build failed");
}
console.log("Built self-contained client.js for GitHub Pages.");
