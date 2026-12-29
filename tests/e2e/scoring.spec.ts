import { expect, test } from "@playwright/test";
import { confirm, createCompetition, openMatch, signIn } from "./helpers";

test("a live score reaches the public page by itself", async ({
  page,
  browser,
}) => {
  await signIn(page);
  const visitor = await browser.newPage();
  await visitor.goto("/sports/fifa?competition=fifa-singles");
  const card = visitor
    .getByRole("main")
    .getByRole("article")
    .filter({ hasText: "Imtiaz Alam" });
  await expect(card).toBeVisible();

  const panel = await openMatch(
    page,
    "FIFA singles",
    "Arif Chowdhury v Imtiaz",
  );
  const goal = panel.getByRole("button", {
    name: "Goals, Imtiaz Alam: one more",
  });
  for (let i = 0; i < 6; i++) await goal.click();
  await expect(panel.getByText("Saved", { exact: true })).toBeVisible();
  // The visitor does nothing and sees 1 + 6 goals.
  await expect(card).toContainText("7", { timeout: 15_000 });
  await visitor.close();
});

test("a FIFA knockout goes to penalties, advances and can be corrected", async ({
  page,
}) => {
  await signIn(page);
  await createCompetition(page, {
    sport: "FIFA",
    name: "FIFA test cup",
    format: "knockout",
    players: ["Anika Sultana", "Dipto Roy", "Fahim Shahriar", "Ishrat Jahan"],
  });
  const goal = (name: string) =>
    page.getByRole("button", { name: `Goals, ${name}: one more` });

  // Semi-final 1: 1-1 and 1-0 on penalties for the first seed.
  let panel = await openMatch(page, "FIFA test cup", "Anika Sultana v");
  await goal("Anika Sultana").click();
  await goal("Ishrat Jahan").click();
  await expect(panel.getByRole("button", { name: "Finalize" })).toBeDisabled();
  await panel.getByLabel("Decided on penalties").check();
  await panel
    .getByRole("button", { name: "Penalties scored, Anika Sultana: one more" })
    .click();
  await confirm(
    page,
    panel.getByRole("button", { name: "Finalize" }),
    "Finalize result",
  );
  await expect(panel.getByText("Anika Sultana won")).toBeVisible();

  panel = await openMatch(page, "FIFA test cup", "Dipto Roy v");
  await goal("Dipto Roy").click();
  await confirm(
    page,
    panel.getByRole("button", { name: "Finalize" }),
    "Finalize result",
  );
  await expect(panel.getByText("Dipto Roy won")).toBeVisible();

  // Both winners met in the final without anyone moving them there.
  panel = await openMatch(page, "FIFA test cup", "Anika Sultana v Dipto Roy");
  await goal("Dipto Roy").click();
  await expect(panel.getByText("Saved", { exact: true })).toBeVisible();

  // Correcting the semi-final changes the final, so it asks first.
  await page.goto("/admin/matches?show=done");
  await page
    .getByRole("link")
    .filter({ hasText: "Anika Sultana v Ishrat Jahan" })
    .click();
  panel = page.getByRole("region", { name: "Match" });
  await panel.getByRole("button", { name: "Correct the result" }).click();
  await goal("Ishrat Jahan").click();
  await panel.getByRole("button", { name: "Save correction" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("listitem").first()).toContainText("Final");
  await dialog.getByRole("button", { name: "Save and clear them" }).click();
  await expect(panel.getByText("Ishrat Jahan won")).toBeVisible();
  await page.goto("/sports/fifa?competition=fifa-test-cup&view=matches");
  await expect(
    page
      .getByRole("link")
      .filter({ hasText: "Ishrat Jahan" })
      .filter({ hasText: "Dipto Roy" }),
  ).toBeVisible();
});

test("the lower player has to win a double elimination final twice", async ({
  page,
}) => {
  await signIn(page);
  await createCompetition(page, {
    sport: "FIFA",
    name: "Double cup",
    format: "knockout",
    players: ["Anika Sultana", "Dipto Roy", "Fahim Shahriar"],
    settings: async () => {
      await page.getByLabel("Knockout type").selectOption("double");
    },
  });
  const win = async (winner: string, match: string) => {
    const panel = await openMatch(page, "Double cup", match);
    await page
      .getByRole("button", { name: `Goals, ${winner}: one more` })
      .click();
    await confirm(
      page,
      panel.getByRole("button", { name: "Finalize" }),
      "Finalize result",
    );
    await expect(panel.getByText(`${winner} won`)).toBeVisible();
  };
  await win("Dipto Roy", "Dipto Roy v Fahim Shahriar");
  await win("Anika Sultana", "Anika Sultana v Dipto Roy");
  await win("Dipto Roy", "Dipto Roy v Fahim Shahriar");
  const bracket = "/sports/fifa?competition=double-cup&view=bracket";
  const twice = page.getByText(/has to win the final twice/).first();
  await page.goto(bracket);
  await expect(twice).toBeVisible();

  await win("Dipto Roy", "Anika Sultana v Dipto Roy");
  await page.goto(bracket);
  await expect(page.getByRole("heading", { name: "Match 2" })).toBeVisible();
  await expect(twice).toBeHidden();
  await win("Dipto Roy", "Final, match 2");
  await page.goto(bracket);
  await page.screenshot({
    path: "test-results/visual/double-final.png",
    fullPage: true,
  });
});

test("records a chess result", async ({ page }) => {
  await signIn(page);
  const panel = await openMatch(page, "Chess rapid", "round 4");
  await expect(panel.getByRole("button", { name: "Finalize" })).toBeDisabled();
  await panel.getByRole("button", { name: /^White wins/ }).click();
  await confirm(
    page,
    panel.getByRole("button", { name: "Finalize" }),
    "Finalize result",
  );
  await expect(panel.getByText(/ won$/)).toBeVisible();
});

test("scores table tennis point by point and undoes a mistake", async ({
  page,
}) => {
  await signIn(page);
  const panel = await openMatch(page, "Table tennis singles", "Rezaul Haque v");
  const point = panel.getByRole("button", { name: "Point for Rezaul Haque" });
  await expect(point).toContainText("9");
  await point.click();
  await expect(point).toContainText("10");
  await panel
    .getByRole("button", { name: "Take back a point from Rezaul Haque" })
    .click();
  await expect(point).toContainText("9");
  await point.click();
  await point.click();
  await expect(panel.getByText(/^Game 4 of 5/)).toBeVisible();
  await expect(panel.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(panel.getByText(/^Game 4 of 5/)).toBeVisible();
});

test("closes a darts round only when everyone has a score", async ({
  page,
}) => {
  await signIn(page, "scorekeeper");
  await openMatch(page, "Darts knockdown", "Round 2");
  const panel = page.getByRole("region", { name: "Match" });
  const close = panel.getByRole("button", { name: "Close the round" });
  await expect(close).toBeDisabled();
  for (const row of await panel.locator("ul > li").all()) {
    const inputs = row.getByRole("textbox");
    for (const input of await inputs.all())
      if (!(await input.inputValue())) await input.fill("20");
    await expect(row.getByRole("status")).toHaveText("Saved");
  }
  await expect(close).toBeEnabled();
  await confirm(page, close, "Close the round");
  await page.goto("/admin/matches");
  await expect(
    page.getByRole("link").filter({ hasText: "Round 3" }),
  ).toBeVisible();
  // A scorekeeper cannot change what is final.
  await page.goto("/admin/matches?show=done&q=darts");
  await page.getByRole("link").filter({ hasText: "Round 2" }).click();
  await expect(panel.getByText(/Ask an event admin/)).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Correct the result" }),
  ).toBeHidden();
});

test("runs a time trial from first time to champion", async ({ page }) => {
  await signIn(page);
  await createCompetition(page, {
    sport: "Need for Speed",
    name: "One lap dash",
    format: "rounds",
    players: ["Mim Chakma", "Saif Mahmud", "Zahid Rana"],
    settings: async () => {
      await page.getByLabel("Who goes to the next round").selectOption("none");
    },
  });
  const panel = await openMatch(page, "One lap dash", "One lap dash");
  const times = {
    "Mim Chakma": "1:10.500",
    "Saif Mahmud": "1:09.250",
    "Zahid Rana": "1:12",
  };
  for (const [name, time] of Object.entries(times)) {
    const row = panel.getByRole("listitem").filter({ hasText: name });
    await row.getByLabel("Race time").fill(time);
    await row.getByLabel("Race time").blur();
    await expect(row.getByRole("status")).toHaveText("Saved");
  }
  await confirm(
    page,
    panel.getByRole("button", { name: "Close the round" }),
    "Close the round",
  );
  await page.goto("/admin/results");
  const section = page.getByRole("region", { name: "One lap dash" });
  await confirm(
    page,
    section.getByRole("button", { name: "Confirm results" }),
    "Confirm results",
  );
  await page.goto("/sports/nfs?competition=one-lap-dash");
  await expect(
    page.getByRole("list", { name: "Winners of One lap dash" }),
  ).toContainText("Saif Mahmud");
  await page.goto("/champions");
  await expect(
    page.getByRole("link").filter({ hasText: "One lap dash" }),
  ).toContainText("ChampionSaif Mahmud");
});
