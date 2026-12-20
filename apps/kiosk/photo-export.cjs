// Keep archived meshes in source, outside the photo-only deployment.
const fs = require("node:fs");
const path = require("node:path");
const target = process.env.NEXT_PUBLIC_PAGES;
const pages = target === "1" || target === "vercel";
const output = path.join(__dirname, pages ? "pages-export" : "out");
const directory = path.join(output, "styles");
for (const file of fs.readdirSync(directory)) {
  if (file.endsWith(".glb")) fs.unlinkSync(path.join(directory, file));
}

if (pages) {
  const dest =
    target === "vercel"
      ? path.join(__dirname, "vercel-site")
      : path.join(__dirname, "pages-site", "barber-mirror");
  fs.mkdirSync(dest, { recursive: true });
  for (const name of fs.readdirSync(output)) {
    if (["models", "wasm", "sw.js", "manifest.webmanifest"].includes(name))
      continue;
    fs.cpSync(path.join(output, name), path.join(dest, name), {
      recursive: true,
    });
  }
  const manifest = JSON.parse(
    fs.readFileSync(path.join(output, "manifest.webmanifest"), "utf8"),
  );
  manifest.start_url = "./";
  for (const icon of manifest.icons) icon.src = "." + icon.src;
  fs.writeFileSync(
    path.join(dest, "manifest.webmanifest"),
    JSON.stringify(manifest),
  );
  const styles = require("../../assets/styles/catalogue.json")
    .filter((s) => s.active)
    .map(
      ({
        id,
        name,
        description,
        minimum,
        instructions,
        thumbnail,
        textures,
        family,
        fade,
      }) => ({
        id,
        name,
        description,
        minimum,
        instructions,
        thumbnail,
        textures,
        family,
        fade,
      }),
    );
  fs.writeFileSync(
    path.join(dest, "catalogue.json"),
    JSON.stringify({
      brand: "The Barber Mirror",
      styles,
      demo: true,
      configured: false,
      provider: "openai",
      retention: 0,
    }),
  );
  fs.writeFileSync(path.join(dest, ".nojekyll"), "");
}
