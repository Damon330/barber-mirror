import { test, expect } from "@playwright/test";
test("GitHub Pages demo compares four views without camera or API", async ({
  page: p,
}) => {
  test.skip(!process.env.PAGES_URL, "Requires the Pages build");
  const problems: string[] = [];
  p.on("pageerror", (e) => problems.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) problems.push(r.url());
  });
  p.on("request", (r) => {
    if (r.method() !== "GET" || r.url().includes("/v1/"))
      problems.push(r.url());
  });
  await p.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw Error("No camera allowed");
    };
  });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(process.env.PAGES_URL!);
  await expect(p.locator(".styleChoices button")).toHaveCount(11);
  await expect(p.locator(".deviceFace img").first()).toHaveJSProperty(
    "complete",
    true,
  );
  await expect(p.getByText("Staff settings")).toHaveCount(0);
  await p.getByRole("button", { name: "Full Afro", exact: true }).click();
  await p.getByRole("link", { name: "Try this style" }).click();
  await expect(p.getByAltText("Full Afro front")).toBeVisible();
  await expect(p.locator("video, input[type=file]")).toHaveCount(0);
  await p.getByText("All four", { exact: true }).click();
  await expect(p.locator(".stage .grid4 img")).toHaveCount(4);
  await p
    .locator(".stage .grid4 img")
    .evaluateAll((images) =>
      Promise.all(images.map((img) => (img as HTMLImageElement).decode())),
    );
  await p.getByText("Show before", { exact: true }).click();
  await p
    .locator(".stage .grid4 img")
    .evaluateAll((images) =>
      Promise.all(images.map((img) => (img as HTMLImageElement).decode())),
    );
  await p.getByText("Show after", { exact: true }).click();
  await p.getByRole("button", { name: "Choose this cut" }).click();
  await p.getByText("Finish demo").click();
  await expect(p.getByRole("heading", { level: 1 })).toBeVisible();
  expect(problems).toEqual([]);
});
