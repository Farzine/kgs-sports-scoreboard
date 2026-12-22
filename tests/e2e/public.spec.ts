import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

const PAGES = [
  "/",
  "/schedule",
  "/leaderboard",
  "/sports/fifa",
  "/sports/fifa?competition=fifa-singles&view=bracket",
  "/sports/chess?view=standings",
  "/sports/nfs",
  "/sports/darts?competition=darts-knockdown",
  "/sports/table-tennis",
  "/display",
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
  await page.goto("/sports/fifa?competition=fifa-singles&view=results");
  await page
    .locator("main")
    .getByRole("link", { name: /FIFA|Final/ })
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
  await page.getByLabel(/Message at the bottom/).fill("Lunch at 13:00");
  await page.getByRole("button", { name: "Save TV display" }).click();
  await expect(page.getByText("TV display saved")).toBeVisible();

  await page.goto("/display");
  await expect(page.getByText("Lunch at 13:00")).toBeVisible();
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

for (const reducedMotion of ["reduce", "no-preference"] as const)
  test(`no TV screen is cut off, motion: ${reducedMotion}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/display");
    const scene = page.locator("section[aria-label]").first();
    await expect(scene).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.keyboard.press("Tab");
    const cut: Record<string, (string | null)[]> = {};
    for (let step = 0; step < 14; step++) {
      // The size has to be right once it has settled, not just at first.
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
              (box.right > innerWidth || box.bottom > innerHeight)
            );
          })
          .map((child) => child.textContent),
      );
      await page.getByLabel("Next scene").click();
    }
    // Both brackets have to be among them, they are the widest.
    expect(Object.keys(cut)).toEqual(
      expect.arrayContaining(["FIFA singles", "Table tennis singles"]),
    );
    expect(Object.entries(cut).filter(([, texts]) => texts.length)).toEqual([]);
  });
