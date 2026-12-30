import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

const PAGES = [
  "/",
  "/schedule",
  "/champions",
  "/sports/fifa",
  "/sports/fifa?competition=fifa-singles&view=bracket",
  "/sports/chess?view=standings",
  "/sports/nfs",
  "/sports/darts?competition=darts-knockdown",
  "/sports/table-tennis",
  "/display",
  "/display?sport=chess",
];

test("every public page opens without a login or an error", async ({
  page,
}) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  for (const path of PAGES) {
    const response = await page.goto(path);
    expect(response!.status(), path).toBe(200);
    await expect(page.locator("main")).toBeVisible();
  }
  expect(problems).toEqual([]);
});

test("a match page shows the players and the score", async ({ page }) => {
  await page.goto("/sports/fifa?competition=fifa-singles&view=matches");
  await page
    .locator("main")
    .getByRole("link", { name: /Finished/ })
    .last()
    .click();
  await expect(page).toHaveURL(/\/matches\/[0-9a-f]{24}$/);
  await expect(page.locator("main")).toContainText("FIFA singles");
});

test("an unknown page says so", async ({ page }) => {
  for (const path of ["/sports/golf", "/matches/abc", "/nothing-here"])
    expect((await page.goto(path))!.status(), path).toBe(404);
});

test("the TV display changes screens and follows the settings", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await signIn(page);
  await page.goto("/admin/settings?tab=display");
  await page.getByLabel("Seconds per screen").fill("5");
  await page.getByLabel(/Message at the bottom/).fill("Lunch at 1:00 PM");
  await page.getByRole("button", { name: "Save TV display" }).click();
  await expect(page.getByText("TV display saved")).toBeVisible();

  await page.goto("/display");
  await expect(page.getByText("Lunch at 1:00 PM")).toBeVisible();
  const scene = page.locator("section[aria-label]").first();
  const first = await scene.getAttribute("aria-label");
  await expect(scene).not.toHaveAttribute("aria-label", first!, {
    timeout: 20_000,
  });
  // Nothing may need scrolling on a television.
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight,
    ),
  ).toBeLessThanOrEqual(0);
});

test("a TV screen shows one sport, and can stay on it", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/display");
  const scene = page.locator("section[aria-label]").first();
  await expect(scene).toBeVisible();
  await page.keyboard.press("Tab");
  // Nothing on a screen may belong to another sport than its title says.
  for (let step = 0; step < 14; step++) {
    const found = await scene.evaluate((element) => ({
      title: element.getAttribute("aria-label")!,
      sports: [
        ...new Set(
          [...element.querySelectorAll<HTMLElement>("[data-sport]")].map(
            (part) => part.dataset.sport!,
          ),
        ),
      ],
    }));
    expect(found.sports.length, found.title).toBeLessThanOrEqual(1);
    await page.getByLabel("Next scene").click();
  }

  await page
    .getByRole("navigation", { name: "Keep this screen on" })
    .getByRole("link", { name: "Chess" })
    .click();
  await expect(page).toHaveURL(/sport=chess/);
  for (let step = 0; step < 4; step++) {
    await expect(scene).toHaveAttribute("aria-label", /^Chess: /);
    await page.getByLabel("Next scene").click();
  }
});

test("a first-time visitor finds every champion", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Champions", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Champions");
  const main = page.getByRole("main");
  await expect(
    main.getByRole("link").filter({ hasText: "Darts 301 cup" }),
  ).toContainText(/Champion/);
  await expect(
    main.getByRole("link").filter({ hasText: "Table tennis doubles" }),
  ).toContainText(/Champion/);
  // An event that is still played has nobody named as its champion.
  await expect(
    main.getByRole("link").filter({ hasText: "FIFA singles" }),
  ).not.toContainText("Champion");
  // The address from before the overall ranking was dropped still works.
  await page.goto("/leaderboard");
  await expect(page).toHaveURL(/\/champions$/);
});

test("every time has 12 hours with AM or PM", async ({ page }) => {
  for (const path of ["/schedule?show=all", "/"]) {
    await page.goto(path);
    const main = page.getByRole("main");
    await expect(main, path).toContainText(/\b(1[0-2]|[1-9]):[0-5]\d [AP]M\b/, {
      useInnerText: true,
    });
    // Race times such as 1:42.310 are no times of day.
    expect(await main.innerText(), path).not.toMatch(
      /\b\d{1,2}:[0-5]\d(?![.\d]| [AP]M)/,
    );
  }
  await signIn(page);
  await page.goto("/admin/schedule");
  await expect(page.getByLabel(/, AM or PM$/).first()).toHaveValue(/^[AP]M$/);
  await expect(page.getByLabel(/, hour$/).first()).toHaveValue(
    /^(1[0-2]|[1-9])$/,
  );
  await expect(page.locator("input[type=time]")).toHaveCount(0);
});

for (const [reducedMotion, width, height] of [
  ["reduce", 1920, 1080],
  ["no-preference", 1920, 1080],
  ["reduce", 1080, 1920],
  ["reduce", 1366, 768],
] as const)
  test(`no TV screen is cut off, ${width} by ${height}, motion: ${reducedMotion}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize({ width, height });
    await page.goto("/display");
    const scene = page.locator("section[aria-label]").first();
    await expect(scene).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.keyboard.press("Tab");
    const cut: Record<string, (string | null)[]> = {};
    for (let step = 0; step < 14; step++) {
      // The size has to be right once the scene has slid in and settled.
      await scene.evaluate((element) =>
        Promise.all(element.getAnimations().map((item) => item.finished)),
      );
      await page.waitForTimeout(300);
      const name = (await scene.getAttribute("aria-label"))!;
      cut[name] = await scene.evaluate((element) =>
        [...element.querySelectorAll("*")]
          .filter((child) => {
            const box = child.getBoundingClientRect();
            return (
              child.childElementCount === 0 &&
              child.textContent &&
              box.width > 1 &&
              (box.right > innerWidth ||
                box.bottom > innerHeight ||
                // A name that does not fit is as bad.
                (box.width > 20 &&
                  getComputedStyle(child).overflow === "hidden" &&
                  (child.scrollWidth > child.clientWidth + 1 ||
                    child.scrollHeight > child.clientHeight + 3)))
            );
          })
          .map((child) => child.textContent),
      );
      await page.getByLabel("Next scene").click();
    }
    // Both brackets have to be among them, they are the widest.
    expect(Object.keys(cut)).toEqual(
      expect.arrayContaining([
        "FIFA: FIFA singles: bracket",
        "Table tennis: Table tennis singles: bracket",
      ]),
    );
    expect(Object.entries(cut).filter(([, texts]) => texts.length)).toEqual([]);
  });
