import { expect, test } from "@playwright/test";
import { openMatch, signIn } from "./helpers";

test("a phone can reach every sport from the menu", async ({ page }) => {
  await page.goto("/");
  for (const sport of ["Chess", "Darts"]) {
    await page.getByRole("button", { name: /menu/i }).click();
    await page.getByRole("dialog").getByRole("link", { name: sport }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(sport);
  }
});

test("a phone does not download the 3D scene", async ({ page }) => {
  const scripts: Promise<string>[] = [];
  page.on("response", (response) => {
    if (response.url().endsWith(".js")) scripts.push(response.text());
  });
  await page.goto("/", { waitUntil: "networkidle" });
  const code = (await Promise.all(scripts)).join("\n");
  expect(code.length).toBeGreaterThan(0);
  expect(code).not.toContain("WebGLRenderer");
});

test("pages do not scroll sideways on a phone", async ({ page }) => {
  await signIn(page);
  for (const path of [
    "/",
    "/schedule",
    "/leaderboard",
    "/sports/fifa?competition=fifa-singles&view=bracket",
    "/sports/chess?view=standings",
    "/admin",
    "/admin/matches",
    "/admin/schedule",
    "/admin/participants",
    "/admin/competitions/new",
    "/admin/results",
  ]) {
    await page.goto(path);
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(extra, path).toBeLessThanOrEqual(0);
  }
});

test("a scorekeeper scores on a phone with large buttons", async ({ page }) => {
  await signIn(page);
  const panel = await openMatch(page, "FIFA singles", "Sadia Karim v Shuvo");
  const button = panel.getByRole("button", {
    name: "Goals, Sadia Karim: one more",
  });
  const box = (await button.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(56);
  await button.tap();
  await expect(panel.getByText("Saved", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Back to all matches" }).click();
  await expect(
    page.getByRole("link").filter({ hasText: "Sadia Karim v Shuvo" }),
  ).toContainText("1-0");
});
