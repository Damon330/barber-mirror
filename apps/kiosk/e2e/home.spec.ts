import { test, expect } from "@playwright/test";
test("Homepage previews, styles and demo use no personal photos", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const requests: string[] = [];
  p.on("request", (r) => {
    if (r.method() === "POST") requests.push(r.url());
  });
  await p.goto("/");
  await p.getByRole("link", { name: "Try demo" }).waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p
    .locator(".deviceFace img")
    .evaluateAll((imgs) =>
      Promise.all(imgs.map((i) => (i as HTMLImageElement).decode())),
    );
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [820, 1180],
    [390, 844],
    [320, 640],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height });
    await p.screenshot({
      path: "../../.checks/home" + width + ".jpg",
      quality: 85,
    });
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
      width,
    );
    expect(
      await p.evaluate(() =>
        Array.from(
          document.querySelectorAll(".heroActions a,.homeNav>a,.deviceShell"),
        ).every(
          (e) =>
            e.getBoundingClientRect().left >= 0 &&
            e.getBoundingClientRect().right <= innerWidth,
        ),
      ),
    ).toBe(true);
  }
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.screenshot({
    path: "../../.checks/whole.jpg",
    quality: 80,
    fullPage: true,
  });
  const slider = p.getByRole("slider", { name: /for Low Taper Fade/ });
  await slider.focus();
  await slider.press("ArrowLeft");
  await expect(slider).toHaveValue("49");
  await p.getByLabel("Next example").click();
  await expect(
    p.getByRole("slider", {
      name: "Compare before and after for Cornrows",
      exact: true,
    }),
  ).toBeVisible();
  await p.getByLabel("Next example").click();
  await expect(
    p.getByAltText("After · High Top Locs", { exact: true }),
  ).toBeVisible();
  await p.getByLabel("Previous example").click();
  await p.getByRole("link", { name: "Hairstyles" }).click();
  await p.getByRole("button", { name: "Full Afro" }).click();
  await expect(p.locator(".anglesGrid input")).toHaveCount(4);
  await expect(p.getByRole("link", { name: "Try this style" })).toHaveAttribute(
    "href",
    "/mirror/?style=full-afro",
  );
  await p.getByText("Can I keep the results?").click();
  await expect(p.locator("details[open] p")).toBeVisible();
  expect(requests).toEqual([]);
  await p.getByRole("link", { name: "Try demo" }).click();
  await p.getByRole("button", { name: "Start demo" }).click();
  for (const a of ["front", "left", "right", "back"])
    await p.getByRole("button", { name: "Use sample " + a }).click();
  await p.getByRole("button", { name: "Browse haircuts" }).click();
  await expect(p.getByAltText("Cornrows front")).toBeVisible();
  await p.getByLabel("End session").click();
  await p.getByText("Delete and finish").click();
  await expect(p.locator("#name")).toBeVisible();
  expect(errors).toEqual([]);
});
test("Mobile navigation and preselected camera style", async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto("/");
  await p.getByLabel("Open navigation").click();
  await p.getByRole("link", { name: "Hairstyles" }).click();
  await p.getByRole("button", { name: "Box Braids" }).click();
  await p.getByRole("link", { name: "Try this style" }).click();
  await expect(p.locator(".featured strong")).toHaveText("Box Braids");
  await expect(p.locator("video")).toHaveCount(0);
  await p.getByRole("link", { name: "The Barber Mirror" }).click();
  await expect(p.getByRole("heading", { level: 1 })).toBeVisible();
});

test("Touch comparison and shop catalogue restrictions", async ({
  browser,
  baseURL,
}) => {
  const ctx = await browser.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    baseURL,
  });
  const p = await ctx.newPage();
  const catalogue = await (await p.request.get("/v1/styles")).json();
  await p.route("**/v1/styles", (r) =>
    r.fulfill({
      json: {
        ...catalogue,
        demo: false,
        styles: catalogue.styles.filter(
          (style: { id: string }) => style.id !== "low-taper-fade",
        ),
      },
    }),
  );
  await p.goto("/");
  await expect(p.locator(".deviceChooser strong")).toHaveText("Cornrows");
  await expect(p.getByRole("link", { name: "Try demo" })).toHaveCount(0);
  await expect(p.locator(".styleChoices button")).toHaveCount(10);
  const slider = p.locator(".deviceFace input");
  await slider.scrollIntoViewIfNeeded();
  const bounds = (await slider.boundingBox())!;
  await p.touchscreen.tap(bounds.x + bounds.width * 0.75, bounds.y + 50);
  await expect
    .poll(async () => Number(await slider.inputValue()))
    .toBeGreaterThan(65);
  await p.getByLabel("Next example").tap();
  await expect(p.locator(".deviceChooser strong")).toHaveText("High Top Locs");
  await ctx.close();
});
