import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("only signed-in people reach the admin area", async ({ page }) => {
  await page.goto("/admin/participants");
  await expect(page).toHaveURL(/\/admin\/login\?next=/);
  await page.getByLabel("Email").fill("event-admin@example.com");
  await page.getByLabel("Password").fill("not the right password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("form").getByRole("alert")).toHaveText(
    "The email address or password is wrong.",
  );
  await page.getByLabel("Password").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  // Back to the page that was asked for.
  await expect(page).toHaveURL(/\/admin\/participants$/);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("a made-up session cookie opens nothing", async ({ page, context }) => {
  await context.addCookies([
    { name: "kite_session", value: "made-up", url: "http://localhost:3210" },
  ]);
  await page.goto("/admin/settings");
  await expect(page).toHaveURL(/\/admin\/login/);
  const file = await page.request.get("/admin/participants/export");
  expect(file.status()).toBe(403);
  expect(await file.text()).not.toContain("department");
});

test("a scorekeeper sees only their own competition", async ({ page }) => {
  await signIn(page, "scorekeeper");
  await expect(
    page.getByRole("link", { name: "Create competition" }),
  ).toBeHidden();
  await page.goto("/admin/matches");
  const choices = page.getByLabel("Competition", { exact: true });
  await expect(choices.locator("option")).toHaveText([
    "All competitions",
    "Darts knockdown",
  ]);
  await page.goto("/admin/participants");
  await expect(
    page.getByRole("button", { name: "Add participant" }),
  ).toBeHidden();
  await page.goto("/admin/settings?tab=accounts");
  await expect(page.getByLabel("Current password")).toBeVisible();
  expect((await page.request.get("/admin/participants/export")).status()).toBe(
    403,
  );
});

test("a super admin adds an account that can sign in", async ({ page }) => {
  await signIn(page, "super-admin");
  await page.goto("/admin/settings?tab=accounts");
  await page.getByRole("button", { name: "Add account" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("New helper");
  await dialog.getByLabel("Email").fill("helper@example.com");
  await dialog.getByLabel("Password").fill("short");
  await dialog.getByRole("button", { name: "Create account" }).click();
  await expect(dialog.getByText("Use at least 12 characters.")).toBeVisible();
  await dialog.getByLabel("Password").fill(process.env.E2E_PASSWORD!);
  await dialog.getByRole("checkbox").first().check();
  await dialog.getByRole("button", { name: "Create account" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("helper@example.com")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByLabel("Email").fill("helper@example.com");
  await page.getByLabel("Password").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Kite Championship 2026" }),
  ).toBeVisible();
});
