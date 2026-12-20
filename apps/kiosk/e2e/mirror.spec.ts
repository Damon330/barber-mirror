import { test, expect, Page } from "@playwright/test";
import { wrap, angles } from "../components/api";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const snap = (p: Page, name: string) =>
  p.screenshot({
    path: "../../.checks/" + name + ".jpg",
    quality: 82,
    fullPage: true,
  });
test("angle labels and carousel", () => {
  expect(angles).toEqual(["front", "left", "right", "back"]);
  expect(wrap(-1, 3)).toBe(2);
  expect(wrap(3, 3)).toBe(0);
});
test("responsive welcome and private demo", async ({ page: p }) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 150));
  });
  await p.goto("/mirror/");
  await p.waitForTimeout(900);
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [320, 640],
    [844, 390],
    [1080, 1920],
    [1920, 1080],
    [1280, 800],
  ]) {
    await p.setViewportSize({ width, height });
    await expect(p.locator("#name")).toHaveCSS("font-size", "16px");
    if (width < 500)
      await expect(p.locator(".intro")).toHaveCSS("font-size", "14px");
    await snap(p, "w" + width);
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
      width,
    );
  }
  await button(p, "Try demo").click();
  await button(p, "Start demo").click();
  for (const a of angles) await button(p, "Use sample " + a).click();
  await button(p, "Browse haircuts").click();
  await button(p, "Choose this cut").waitFor();
  await expect(button(p, "Choose this cut")).toBeEnabled();
  await snap(p, "gallery");
  await button(p, "left").click();
  await button(p, "Next style").click();
  await expect(p.getByAltText("360 Waves left")).toBeVisible();
  await button(p, "Show before").click();
  await button(p, "Show after").click();
  await button(p, "Favourite").click();
  await button(p, "front").click();
  await button(p, "All four").click();
  await expect(p.locator(".stage .grid4 img")).toHaveCount(4);
  await snap(p, "four");
  await button(p, "Show before").click();
  await expect(p.getByText("Original photos", { exact: true })).toBeVisible();
  await button(p, "Show after").click();
  await button(p, "Enlarge right").click();
  await expect(p.getByAltText("360 Waves right")).toBeVisible();
  await expect(p.locator("canvas")).toHaveCount(0);
  await button(p, "Choose this cut").click();
  await button(p, "Confirm cut").click();
  await button(p, "Finish and delete").click();
  await expect(p.locator("#name")).toHaveValue("");
  expect(errors).toEqual([]);
});
for (const configured of [false, true])
  test(
    "permission failure and uploads, configured=" + configured,
    async ({ page: p }) => {
      const requests: string[] = [];
      const catalogue = await (await p.request.get("/v1/styles")).json();
      await p.route("**/v1/styles", async (route) => {
        await route.fulfill({
          json: { ...catalogue, provider: "openai", configured },
        });
      });
      await p.route("**/previews", async (route) => {
        expect(route.request().postDataJSON().provider).toBe("openai");
        requests.push(route.request().postDataJSON().style);
        if (requests.length === 2) {
          await route.fulfill({
            json: {
              id: "test-edit",
              state: "running",
              results: { front: "/styles/360-waves-front.webp" },
              errors: {},
              progress: 25,
            },
          });
          return;
        }
        await route.fulfill({
          json: {
            id: "",
            state: "failed",
            results: {},
            errors: { job: "invalid_key" },
          },
        });
      });
      await p.route("**/jobs/test-edit", async (route) => {
        await route.fulfill({
          json: {
            id: "test-edit",
            state: "succeeded",
            results: Object.fromEntries(
              angles.map((a) => [a, "/styles/360-waves-" + a + ".webp"]),
            ),
            errors: {},
            progress: 100,
          },
        });
      });
      await p.setViewportSize({ width: 390, height: 844 });
      await p.addInitScript(() => {
        navigator.mediaDevices.getUserMedia = async () => {
          throw new Error("denied");
        };
      });
      await p.goto("/mirror/");
      await p.locator("#name").fill("Tester");
      await p.getByRole("checkbox").check({ force: true });
      await button(p, "Take photos").click();
      await button(p, "Retry camera").waitFor();
      for (const a of angles) {
        await p
          .locator("input[type=file]")
          .setInputFiles("public/styles/original-" + a + ".webp");
        await p.waitForResponse(
          (r) => r.url().endsWith("/captures") && r.status() === 200,
        );
        await p.waitForTimeout(150);
      }
      await button(p, "Browse haircuts").click();
      await expect(
        p.getByText("Original photo", { exact: true }),
      ).toBeVisible();
      await button(p, "Next style").click();
      await button(p, "All four").click();
      await expect(p.locator(".stage .grid4 img")).toHaveCount(4);
      await snap(p, configured ? "generate" : "local");
      expect(requests).toEqual([]);
      if (configured) {
        await button(p, "Generate four views").click();
        await expect(button(p, "Retry missing views")).toBeVisible();
        await button(p, "Next style").click();
        await button(p, "Previous style").click();
        await expect(button(p, "Retry missing views")).toBeVisible();
        expect(requests).toEqual(["360-waves"]);
        await button(p, "Retry missing views").click();
        await expect(button(p, "Choose this cut")).toBeEnabled();
        await expect(p.getByText("AI preview", { exact: true })).toBeVisible();
        await button(p, "Show before").click();
        await expect(
          p.getByText("Original photos", { exact: true }),
        ).toBeVisible();
        await button(p, "Show after").click();
        await button(p, "Enlarge left").click();
        await expect(p.getByAltText("360 Waves left")).toBeVisible();
        expect(requests).toEqual(["360-waves", "360-waves"]);
      } else {
        await expect(p.getByText(/AI previews need staff/)).toBeVisible();
        await expect(button(p, "Generate four views")).toHaveCount(0);
      }
      await button(p, "End session").click();
      await button(p, "Delete and finish").click();
    },
  );
test("synthetic camera auto shutter, manual retake and release", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    const w = window as any;
    w.calls = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      w.calls++;
      const im = new Image();
      im.src = "/styles/original-front.webp";
      await im.decode();
      const c = document.createElement("canvas");
      c.width = 720;
      c.height = 720;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#888";
      ctx.fillRect(0, 0, 720, 720);
      ctx.drawImage(im, 80, 80, 560, 560);
      const stream = c.captureStream(12);
      const timer = setInterval(() => {
        if (!stream.active) clearInterval(timer);
        else ctx.drawImage(im, 80, 80, 560, 560);
      }, 80);
      w.stream = stream;
      return stream;
    };
  });
  await p.goto("/mirror/");
  await p.locator("#name").fill("Camera");
  expect(await p.evaluate(() => (window as any).calls)).toBe(0);
  await p.getByRole("checkbox").check({ force: true });
  await button(p, "Take photos").click();
  await expect(p.getByText("Turn to your left", { exact: true })).toBeVisible({
    timeout: 24000,
  });
  await button(p, "Auto capture on").click();
  await button(p, "Take photo").click();
  await expect(
    p.getByText("Turn to your right", { exact: true }),
  ).toBeVisible();
  await button(p, "Take photo").click();
  await expect(
    p.getByText("Show the back of your head", { exact: true }),
  ).toBeVisible();
  await button(p, "Take photo").click();
  await expect(button(p, "Browse haircuts")).toBeVisible();
  await expect(button(p, "Add rotation")).toHaveCount(0);
  expect(await p.evaluate(() => (window as any).stream.active)).toBe(false);
  await p
    .getByRole("button", { name: /left.*Retake/i })
    .first()
    .click();
  await button(p, "Take photo").click();
  await expect(button(p, "Browse haircuts")).toBeVisible();
  await button(p, "End session").click();
  await button(p, "Delete and finish").click();
  await expect(p.locator("#name")).toBeVisible();
  expect(await p.evaluate(() => (window as any).stream.active)).toBe(false);
});
test("staff metrics and keyboard", async ({ page: p }) => {
  await p.goto("/mirror/");
  await button(p, "Staff settings").click();
  await p.getByLabel("Staff passphrase").fill("mirror-local");
  await button(p, "Sign in").click();
  await expect(button(p, "Register this browser")).toBeVisible();
  await button(p, "Close").click();
  await button(p, "On-screen keyboard").click();
  await button(p, "A").click();
  await button(p, "B").click();
  await button(p, "Done").click();
  await expect(p.locator("#name")).toHaveValue("Ab");
});
test("touch swipe and four-photo comparison", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 820, height: 1180 },
    baseURL,
  });
  const p = await context.newPage();
  await p.goto("/mirror/");
  await button(p, "Try demo").tap();
  await button(p, "Start demo").tap();
  for (const a of angles) await button(p, "Use sample " + a).tap();
  await button(p, "Browse haircuts").tap();
  await expect(button(p, "Choose this cut")).toBeEnabled();
  const stage = await p.locator(".stage").boundingBox();
  const x = stage!.x + stage!.width / 2,
    y = stage!.y + stage!.height / 2;
  let cd = await context.newCDPSession(p);
  async function touch(
    type: "touchStart" | "touchMove" | "touchEnd",
    xs: number[],
  ) {
    await cd.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: xs.map((dx, id) => ({ x: x + dx, y, id: id + 1 })),
    });
  }
  await touch("touchStart", [90]);
  await touch("touchMove", [-90]);
  await touch("touchEnd", []);
  await expect(p.getByRole("heading", { name: "360 Waves" })).toBeVisible();
  await expect(button(p, "Choose this cut")).toBeEnabled();
  await snap(p, "tablet");
  await cd.detach();
  await button(p, "All four").tap();
  await expect(button(p, "Enlarge back")).toBeVisible({ timeout: 3000 });
  await button(p, "Enlarge back").tap();
  await expect(p.getByAltText("360 Waves back")).toBeVisible();
  await button(p, "Show before").tap();
  await expect(p.getByAltText("Before")).toBeVisible();
  await button(p, "End session").tap();
  await button(p, "Delete and finish").tap();
  await context.close();
});

test("kiosk clears abandoned sessions", async ({ page: p }) => {
  await p.clock.install();
  await p.addInitScript(() => localStorage.setItem("kiosk", "true"));
  await p.goto("/mirror/");
  await button(p, "Try demo").click();
  await button(p, "Start demo").click();
  await button(p, "Use sample front").click();
  await button(p, "Use sample left").waitFor();
  await p.clock.fastForward(92000);
  await p.getByText(/Tap to stay/).click();
  await p.clock.fastForward(40000);
  await button(p, "Use sample left").waitFor();
  await p.clock.fastForward(82000);
  await expect(p.locator("#name")).toHaveValue("");
  await expect(p.locator("video")).toHaveCount(0);
});

test("African collection, angle retention, previews and confirmation", async ({
  page: p,
}) => {
  test.setTimeout(130000);
  const errors: string[] = [];
  p.on("pageerror", (error) => errors.push(error.message));
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto("/mirror/");
  await button(p, "Try demo").click();
  await button(p, "Start demo").click();
  for (const a of angles) await button(p, "Use sample " + a).click();
  await button(p, "Browse haircuts").click();
  await expect(button(p, "Choose this cut")).toBeEnabled();
  await button(p, "left").click();
  await button(p, "Browse all (11)").click();
  const dialog = p.getByRole("dialog", { name: "Browse styles" });
  await expect(dialog.locator(".styleGrid button")).toHaveCount(11);
  await snap(p, "collection");
  await dialog.getByRole("button", { name: "Braids", exact: true }).click();
  await expect(dialog.locator(".styleGrid button")).toHaveCount(2);
  await dialog.getByRole("button", { name: "Box Braids", exact: true }).click();
  await expect(p.getByAltText("Box Braids left")).toBeVisible();
  await button(p, "Favourite").click();
  await button(p, "Browse all (11)").click();
  await dialog.getByRole("button", { name: "Favourites" }).click();
  await expect(dialog.locator(".styleGrid button")).toHaveCount(1);
  await button(p, "Close styles").click();
  await p.setViewportSize({ width: 1280, height: 800 });
  await button(p, "front").click();
  const list = [
    "Cornrows",
    "High Top Locs",
    "Full Afro",
    "Box Braids",
    "Two-Strand Twists",
    "Bantu Knots",
    "Frohawk",
    "Loc Bun",
  ];
  for (const name of list) {
    await button(p, name).click();
    await expect(p.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(button(p, "Choose this cut")).toBeEnabled();
    await expect(p.getByAltText(name + " front")).toBeVisible();
  }
  await button(p, "Choose this cut").click();
  await expect(p.getByRole("heading", { name: "Loc Bun" })).toBeVisible();
  await button(p, "Confirm cut").click();
  await button(p, "Finish and delete").click();
  expect(errors).toEqual([]);
});
