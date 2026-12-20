const fs = require("node:fs"),
  sharp = require("sharp");
fs.mkdirSync("public/wasm", { recursive: true });
const dir = "node_modules/@mediapipe/tasks-vision/wasm/";
for (const f of fs.readdirSync(dir).filter((f) => f.startsWith("vision_")))
  fs.copyFileSync(dir + f, "public/wasm/" + f);
for (const [y, id] of [
  "original",
  "low-taper-fade",
  "360-waves",
  "flat-top",
].entries()) {
  for (const [x, a] of ["front", "left", "right", "back"].entries()) {
    sharp("../../assets/styles/set.png")
      .extract({ left: x * 312 + 3, top: y * 315 + 4, width: 305, height: 305 })
      .webp({ quality: 97 })
      .toFile("public/styles/" + id + "-" + a + ".webp");
  }
}
if (fs.existsSync("public/cover.png"))
  sharp("public/cover.png").webp({ quality: 92 }).toFile("public/cover.webp");
for (const size of [192, 512])
  sharp("public/icon.svg")
    .resize(size)
    .png()
    .toFile("public/icon-" + size + ".png");
const collections = {
  braids: ["cornrows", "high-top-locs", "full-afro", "box-braids"],
  twists: ["two-strand-twists", "bantu-knots", "frohawk", "loc-bun"],
};
for (const [sheet, styles] of Object.entries(collections)) {
  for (const [row, id] of styles.entries()) {
    for (const [col, angle] of ["front", "left", "right", "back"].entries()) {
      sharp("../../assets/styles/" + sheet + ".png")
        .extract({
          left: col * 313 + 4,
          top: row * 313 + 4,
          width: 305,
          height: 305,
        })
        .webp({ quality: 97 })
        .toFile("public/styles/" + id + "-" + angle + ".webp");
    }
  }
}
