import { expect, type Locator, type Page } from "@playwright/test";

export type Account = "super-admin" | "event-admin" | "scorekeeper" | "viewer";

export async function signIn(page: Page, account: Account = "event-admin") {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(`${account}@example.com`);
  await page.getByLabel("Password").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

/** Opens a match on the score desk by searching for one of its players. */
export async function openMatch(page: Page, competition: string, text: string) {
  await page.goto("/admin/matches");
  await page
    .getByLabel("Competition", { exact: true })
    .selectOption({ label: competition });
  await page.getByRole("link").filter({ hasText: text }).first().click();
  const panel = page.getByRole("region", { name: "Match" });
  await expect(panel).toBeVisible();
  return panel;
}

/** Presses a button and agrees in the dialog that follows. */
export async function confirm(page: Page, button: Locator, action: string) {
  await button.click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: action, exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeHidden();
  // The button goes away when the server has done it.
  await expect(button).toBeHidden();
}

export async function createCompetition(
  page: Page,
  input: {
    sport: string;
    name: string;
    format: string;
    players: string[];
    settings?: (page: Page) => Promise<void>;
  },
) {
  await page.goto("/admin/competitions/new");
  await page.getByRole("button", { name: input.sport, exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill(input.name);
  await page.getByLabel("Format", { exact: true }).selectOption(input.format);
  await input.settings?.(page);
  await page.getByRole("button", { name: "Create competition" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(input.name);
  for (const player of input.players)
    await page.getByRole("checkbox", { name: player }).check();
  await page
    .getByRole("button", { name: `Add ${input.players.length} players` })
    .click();
  await expect(
    page.getByRole("heading", { name: `${input.players.length} entries` }),
  ).toBeVisible();
  await confirm(
    page,
    page.getByRole("button", { name: "Draw by seed" }),
    "Make the draw",
  );
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(
    page.getByRole("button", { name: "Hide from public" }),
  ).toBeVisible();
}
