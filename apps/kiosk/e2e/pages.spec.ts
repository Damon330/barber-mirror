import { test, expect } from "@playwright/test";
test("Public demo compares four views without camera or API", async ({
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

test.describe("Responsive public mirror", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  test.skip(!process.env.PAGES_URL, "Requires a public build");
  test("Touch comparison, motion preferences, angle selection and favourites", async ({
    page,
  }) => {
    await page.goto(process.env.PAGES_URL!);
    const particles = page.locator(".particles");
    await expect(particles).toHaveAttribute("data-active", "true");
    const mote = particles.locator("i").first();
    await expect(mote).toHaveCSS("animation-play-state", "running");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(mote).toHaveCSS("animation-name", "none");
    await page.getByLabel("Next example").tap();
    await expect(page.locator(".deviceChooser strong")).toHaveText("Cornrows");
    const range = page.locator(".deviceFace input");
    const b = (await range.boundingBox())!;
    await page.touchscreen.tap(b.x + 0.7 * b.width, b.y + b.height * 0.3);
    await expect
      .poll(async () => Number(await range.inputValue()))
      .toBeGreaterThan(65);
    const drag = await page.context().newCDPSession(page);
    const point = (fraction: number) => [
      { x: b.x + b.width * fraction, y: b.y + b.height * 0.7 },
    ];
    await drag.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: point(0.7),
    });
    for (const x of [0.6, 0.5, 0.4, 0.25])
      await drag.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: point(x),
      });
    await drag.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await drag.detach();
    await expect
      .poll(async () => Number(await range.inputValue()))
      .toBeLessThan(40);
    await page.getByLabel("Open navigation").tap();
    await expect(page.getByLabel("Close navigation")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByLabel("Open navigation")).toBeFocused();
    await page.getByLabel("Open navigation").tap();
    await page.getByRole("link", { name: "Hairstyles" }).tap();
    await expect(particles).toHaveAttribute("data-active", "false");
    await page.getByRole("button", { name: "Box Braids" }).tap();
    for (const angle of ["left", "right", "back", "front"]) {
      await page
        .locator(".viewSwitch")
        .getByRole("button", { name: angle })
        .tap();
      await expect(
        page.locator(".anglesGrid input:visible"),
      ).toHaveAccessibleName(
        "Compare before and after for Box Braids " + angle,
      );
    }
    await page.getByRole("link", { name: "Try this style" }).tap();
    await expect(page.getByAltText("Box Braids front")).toBeVisible();
    await page.getByLabel("Favourite", { exact: true }).tap();
    await page.getByRole("button", { name: /Browse all/ }).tap();
    await page.getByRole("button", { name: "Favourites", exact: true }).tap();
    await expect(page.locator(".styleGrid button")).toHaveCount(1);
    await page.getByRole("dialog").getByText("Box Braids").tap();
    await page.getByLabel("Next style").tap();
    await expect(page.getByAltText("Two-Strand Twists front")).toBeVisible();
  });
  test("Drag a divider with an uneven start, then scroll beside it", async ({
    page,
  }) => {
    await page.goto(process.env.PAGES_URL!);
    await page.locator(".styleChoices button").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    const cdp = await page.context().newCDPSession(page);
    const touch = (
      type: "touchStart" | "touchMove" | "touchEnd",
      x = 0,
      y = 0,
    ) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y }],
      });
    for (const selector of [".deviceFace .wipe", ".anglesGrid .wipe:visible"]) {
      const frame = page.locator(selector);
      await frame.scrollIntoViewIfNeeded();
      const handle = frame.locator(".splitRule span");
      const input = frame.locator("input");
      const h = (await handle.boundingBox())!;
      const x = h.x + h.width / 2,
        y = h.y + h.height / 2;
      const origin = await page.evaluate(() => window.scrollY);
      await touch("touchStart", x, y);
      await touch("touchMove", x + 2, y - 15);
      await touch("touchMove", x + 15, y - 20);
      await touch("touchMove", x + 90, y - 24);
      // Check the visible handle before release, not just the final input value.
      await expect
        .poll(async () => (await handle.boundingBox())!.x)
        .toBeGreaterThan(h.x + 80);
      await touch("touchMove", x - 85, y - 15);
      await expect
        .poll(async () => (await handle.boundingBox())!.x)
        .toBeLessThan(h.x - 75);
      await touch("touchEnd");
      expect(await page.evaluate(() => window.scrollY)).toBe(origin);
      const value = await input.inputValue();
      await touch("touchStart", x + 80, y);
      for (const dy of [30, 70, 120]) await touch("touchMove", x + 80, y - dy);
      await touch("touchEnd");
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThan(origin + 35);
      await expect(input).toHaveValue(value);
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: "instant" }),
      );
    }
    await cdp.detach();
  });
  test("Controls fit phones, landscape, tablets and desktop", async ({
    page,
  }) => {
    for (const path of ["", "mirror/"]) {
      await page.goto(new URL(path, process.env.PAGES_URL!).href);
      await page
        .locator(path ? ".stage img" : ".styleChoices button")
        .first()
        .waitFor();
      await page.evaluate(() => document.fonts.ready);
      for (const [width, height] of [
        [320, 568],
        [360, 740],
        [375, 667],
        [390, 844],
        [430, 932],
        [844, 390],
        [820, 1180],
        [1280, 800],
      ]) {
        await page.setViewportSize({ width, height });
        const size = await page.evaluate(
          () => document.documentElement.scrollWidth,
        );
        expect(size, path + " at " + width).toBe(width);
        const action = page.locator(
          path ? ".gallery .primary" : ".heroActions .solid",
        );
        const heading = page.locator(path ? ".title h2" : ".pitch h1");
        const sizePx = await heading.evaluate((el) =>
          parseFloat(getComputedStyle(el).fontSize),
        );
        const mobile = width < 500;
        const limit = path ? (mobile ? 26 : 42) : mobile ? 40 : 94;
        expect(sizePx).toBeGreaterThanOrEqual(path ? 22 : 30);
        expect(sizePx).toBeLessThanOrEqual(limit);
        await expect(page.locator("body")).toHaveCSS("font-size", "14px");
        expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        if (width < 500 || height === 390)
          await expect(action).toBeInViewport({ ratio: 1 });
        if (path) {
          const strip = await page.locator(".strip").boundingBox();
          const button = await action.boundingBox();
          expect(button!.y).toBeGreaterThanOrEqual(strip!.y + strip!.height);
        }
      }
    }
  });
});
