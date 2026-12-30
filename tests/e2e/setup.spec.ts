import { expect, test } from "@playwright/test";
import { confirm, createCompetition, signIn } from "./helpers";

test("creates an event and changes it", async ({ page }) => {
  await signIn(page, "super-admin");
  await page.goto("/admin/events");
  await page.getByRole("button", { name: "Create event" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Create event" }).click();
  await expect(dialog.getByText("Enter a title.")).toBeVisible();
  await dialog.getByLabel("Title").fill("Spring cup");
  await dialog.getByLabel("Date").fill("2027-04-10");
  await expect(dialog.getByLabel("Timezone")).toHaveValue("Asia/Dhaka");
  await dialog.getByRole("button", { name: "Create event" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { name: "Spring cup" })).toBeVisible();
  await expect(page.getByText("Saturday 10 April 2027")).toBeVisible();
  // A draft cannot be put on the public site.
  await expect(
    page.getByRole("button", { name: "Show on public site" }),
  ).toBeDisabled();

  await page.getByRole("button", { name: "Edit Spring cup" }).click();
  await dialog.getByLabel("Status").selectOption("archived");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: "Spring cup" })
      .getByText("Archived"),
  ).toBeVisible();
  await confirm(
    page,
    page.getByRole("button", { name: "Delete Spring cup" }),
    "Delete event",
  );
  await expect(page.getByRole("heading", { name: "Spring cup" })).toBeHidden();
});

test("registers participants one by one and from a file", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/participants?add=1");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Zubair Test");
  await dialog.getByLabel("Department").fill("Web");
  await dialog.getByLabel("Designation").fill("Engineer");
  await dialog.getByRole("button", { name: "Add participant" }).click();
  await expect(page.getByText("Zubair Test was added")).toBeVisible();
  await expect(dialog.getByLabel("Name")).toHaveValue("");
  await expect(dialog.getByLabel("Designation")).toHaveValue("");
  await expect(dialog.getByLabel("Department")).toHaveValue("Web");
  await dialog.getByRole("button", { name: "Done" }).click();

  await page.getByRole("button", { name: "Import CSV" }).click();
  await dialog.getByLabel("CSV file").setInputFiles({
    name: "people.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "name,department,designation\nYasmin Import,QA,Test lead\nZubair Test,Web,\n",
    ),
  });
  await dialog.getByRole("button", { name: "Import" }).click();
  await expect(
    dialog.getByText("1 person added, 1 line skipped"),
  ).toBeVisible();
  await expect(dialog.getByText(/Zubair Test is already/)).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();

  await page.getByRole("searchbox").fill("test lead");
  await expect(page).toHaveURL(/q=test/);
  await expect(page.getByText("Yasmin Import")).toBeVisible();
  await expect(page.getByText("Zubair Test")).toBeHidden();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Export CSV" }).click(),
  ]);
  const text = await (await download.createReadStream()).toArray();
  expect(Buffer.concat(text).toString()).toContain("Yasmin Import");
});

test("corrects a messy file with AI and adds people after a check", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/participants");
  await page.getByRole("button", { name: "Import CSV" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText("name,department,designation,email,status"),
  ).toBeVisible();

  const info = dialog.getByRole("button", { name: "How the AI" });
  const explanation = page.getByRole("tooltip");
  await expect(explanation).toBeHidden();
  await info.hover();
  await expect(explanation).toContainText("OpenRouter");
  // Escape closes the explanation, not the dialog.
  await page.keyboard.press("Escape");
  await expect(explanation).toBeHidden();
  await expect(dialog).toBeVisible();

  // The answer to this file is in fake-openrouter.mjs.
  await dialog.getByLabel("CSV file").setInputFiles({
    name: "messy.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Full Name;Dept;Mail\nSHIRIN messy;q.a;shirin@example,com\nTidy Person;Web;\n???;;\n",
    ),
  });
  await dialog.getByRole("button", { name: "Correct with AI" }).click();
  await expect(dialog.getByText("2 people found, 1 changed.")).toBeVisible();
  await expect(
    dialog.getByText(
      "Line 2 in your file: SHIRIN messy;q.a;shirin@example,com",
    ),
  ).toBeVisible();
  await expect(
    dialog.getByText("Line 3 in your file: Tidy Person;Web;"),
  ).toBeVisible();
  await expect(dialog.getByText("Line 4: ???;;")).toBeVisible();
  // The page behind the dialog still has nobody new.
  await expect(page.locator("main").getByText("Shirin Messy")).toHaveCount(0);

  await dialog.getByRole("button", { name: "Add 2 people" }).click();
  await expect(dialog.getByText("2 people added.")).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(page.getByText("QA, shirin@example.com")).toBeVisible();
});

test("puts a team together inside a competition", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/competitions/new");
  await page.getByRole("button", { name: "FIFA", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Team cup");
  await page.getByLabel("Who enters").selectOption("team");
  await page.getByRole("button", { name: "Create competition" }).click();
  await page.getByLabel("Name of the team").fill("Red kites");
  await page.getByRole("checkbox", { name: "Joy Barua" }).check();
  await page.getByRole("checkbox", { name: "Arif Chowdhury" }).check();
  await page.screenshot({ path: "test-results/visual/team-form.png" });
  await page.getByRole("button", { name: "Add team with 2 players" }).click();
  await expect(page.getByRole("heading", { name: "1 entry" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove Red kites" }),
  ).toBeVisible();
  await expect(page.getByLabel("Name of the team")).toHaveValue("");
  // Whoever is in a team cannot be in a second one of the same competition.
  await expect(page.getByRole("checkbox", { name: "Joy Barua" })).toBeHidden();
});

test("creates a competition, draws it, schedules it and publishes it", async ({
  page,
}) => {
  await signIn(page);
  await createCompetition(page, {
    sport: "Table tennis",
    name: "Lunch cup",
    format: "knockout",
    players: ["Arif Chowdhury", "Nabila Rahim", "Tanvir Hasan", "Joy Barua"],
  });
  await page.goto("/sports/table-tennis?competition=lunch-cup&view=bracket");
  await expect(page.getByText("Arif Chowdhury").first()).toBeVisible();

  // The draw has planned every match.
  await page.goto("/admin/schedule?show=untimed");
  await page.getByRole("searchbox").fill("lunch cup");
  await expect(page.getByText("No match fits these filters.")).toBeVisible();
  await page.goto("/admin/schedule");
  await page.getByRole("button", { name: "Plan times again" }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Competition")
    .selectOption({ label: "Lunch cup (4 open)" });
  await dialog.getByLabel("First match", { exact: true }).fill("2026-12-30");
  await dialog.getByLabel("First match, hour").selectOption("1");
  await dialog.getByLabel("First match, AM or PM").selectOption("PM");
  await dialog.getByLabel("Minutes per match").fill("20");
  await dialog
    .getByLabel("Tables, boards or consoles")
    .fill("Table 8, Table 9");
  await dialog.getByRole("button", { name: "Fill in 4 matches" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("searchbox").fill("lunch cup");
  await expect(page.getByRole("group", { name: /^Time of/ })).toHaveCount(4);

  // Two matches at the same table and time.
  await page
    .getByLabel("Place of Tanvir Hasan v Nabila Rahim")
    .or(page.getByLabel("Place of Nabila Rahim v Tanvir Hasan"))
    .fill("Table 8");
  await page
    .getByRole("button", { name: "Save" })
    .and(page.locator(":enabled"))
    .click();
  await expect(page.getByRole("region", { name: "Overlaps" })).toContainText(
    "both use Table 8",
  );
  await page.goto("/schedule");
  await expect(page.getByText("Lunch cup").first()).toBeVisible();
});

test("shows the chess bracket with numbers and rounds from left to right", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/competitions/new");
  await page.getByRole("button", { name: "Chess", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Six groups");
  await page.getByLabel("Choose the number of groups").uncheck();
  await page.getByLabel("Groups", { exact: true }).fill("6");
  await page.getByLabel("Knockout type").selectOption("double");
  await page.getByRole("button", { name: "Create competition" }).click();
  const boxes = page.getByRole("checkbox");
  await expect(boxes.nth(11)).toBeVisible();
  for (let index = 0; index < 12; index++) await boxes.nth(index).check();
  await page.getByRole("button", { name: "Add 12 players" }).click();
  const last = page.getByRole("region", { name: "Group F", exact: true });
  await expect(last.getByRole("listitem")).toHaveCount(2);
  await confirm(
    page,
    page.getByRole("button", { name: "Draw with these groups" }),
    "Make the draw",
  );
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(
    page.getByRole("button", { name: "Hide from public" }),
  ).toBeVisible();
  await page.goto("/sports/chess?competition=six-groups&view=bracket");
  const upper = page.getByRole("region", { name: "Upper bracket" });
  const lower = page.getByRole("region", { name: "Losers bracket and final" });
  // No bye fills the first round.
  await expect(upper.getByRole("link")).toHaveCount(11);
  await expect(upper.getByRole("heading", { level: 3 })).toHaveText([
    "Round 1",
    "Round 2",
    "Round 3",
    "Round 4",
  ]);
  await expect(upper.getByRole("listitem").nth(5)).toContainText(
    /6.*1st in Group C.*Winner of 2/,
  );
  await expect(lower.getByRole("listitem").first()).toContainText(
    /12.*Loser of 8.*Loser of 1/,
  );
  for (const width of [320, 390, 834, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: `test-results/visual/six-groups-${width}.png`,
      fullPage: true,
    });
  }

  // With two players in match 1, the television shows the bracket.
  await page.goBack();
  await page
    .getByRole("button", { name: /^Edit Round 1, match 1:/ })
    .filter({ visible: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("First player").selectOption({ index: 1 });
  await dialog.getByLabel("Second player").selectOption({ index: 2 });
  await dialog.getByRole("button", { name: "Save match" }).click();
  await expect(dialog).toBeHidden();
  for (const [width, height] of [
    [1920, 1080],
    [1080, 1920],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/display?sport=chess");
    const scene = page.locator("section[aria-label]").first();
    for (const part of ["upper bracket", "losers bracket and final"]) {
      const name = `Chess: Six groups: ${part}`;
      for (let step = 0; step < 12; step++) {
        if ((await scene.getAttribute("aria-label")) === name) break;
        await page.keyboard.press("Tab");
        await page.getByLabel("Next scene").click();
      }
      await expect(scene).toHaveAttribute("aria-label", name);
      await page.waitForTimeout(800);
      await page.screenshot({
        path: `test-results/visual/six-groups-tv-${part.split(" ")[0]}-${width}.png`,
      });
    }
  }
});

test("edits a match in the bracket", async ({ page }) => {
  await signIn(page);
  await createCompetition(page, {
    sport: "FIFA",
    name: "Edited cup",
    format: "knockout",
    players: ["Anika Sultana", "Dipto Roy", "Fahim Shahriar", "Joy Barua"],
  });
  const box = (names: RegExp) =>
    page.getByRole("button", { name: names }).filter({ visible: true });
  await box(/Edit semi-final: Anika Sultana v Joy Barua/i).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Second player").selectOption("Dipto Roy");
  await expect(
    dialog.getByText("Swaps places with Joy Barua in semi-final."),
  ).toBeVisible();
  await dialog.getByLabel("Time, hour").selectOption("4");
  await dialog.getByLabel("Place", { exact: true }).fill("Console 7");
  await page.screenshot({ path: "test-results/visual/edit-match.png" });
  await dialog.getByRole("button", { name: "Save match" }).click();
  await expect(dialog).toBeHidden();
  await expect(box(/semi-final: Anika Sultana v Dipto Roy/i)).toBeVisible();
  await expect(box(/semi-final: Joy Barua v Fahim Shahriar/i)).toBeVisible();
  await expect(page.getByLabel("Set by hand").first()).toBeVisible();
  await page.screenshot({
    path: "test-results/visual/edit-bracket.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 700 });
  await box(/semi-final: Anika Sultana v Dipto Roy/i).click();
  await expect(dialog.getByLabel("Place", { exact: true })).toHaveValue(
    "Console 7",
  );
  await page.screenshot({ path: "test-results/visual/edit-match-phone.png" });
  // The public page has no editor.
  await page.goto("/sports/fifa?competition=edited-cup&view=bracket");
  await expect(page.getByRole("button", { name: /^Edit/ })).toHaveCount(0);
});

test("arranges groups by drag and drop and by keyboard", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/competitions/new");
  await page.getByRole("button", { name: "Chess", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Group cup");
  await expect(page.getByLabel("Format", { exact: true })).toHaveValue(
    "groups_knockout",
  );
  await page.getByLabel("Knockout type").selectOption("double");
  await expect(page.getByLabel("Play a match for third place")).toBeHidden();
  await page.getByRole("button", { name: "Create competition" }).click();
  const players = [
    "Anika Sultana",
    "Arif Chowdhury",
    "Dipto Roy",
    "Fahim Shahriar",
    "Farhana Mitu",
    "Imtiaz Alam",
    "Ishrat Jahan",
    "Joy Barua",
  ];
  for (const player of players)
    await page.getByRole("checkbox", { name: player }).check();
  await page.getByRole("button", { name: "Add 8 players" }).click();

  const group = (name: string) =>
    page.getByRole("region", { name: `Group ${name}`, exact: true });
  const names = (name: string) =>
    group(name).locator("[data-entry] > span:nth-child(2)");
  // Eight entries suit two groups. One more and back again.
  await expect(group("B").getByRole("listitem")).toHaveCount(4);
  await expect(group("C")).toBeHidden();
  await page.getByRole("button", { name: "More groups" }).click();
  await expect(group("C")).toBeVisible();
  await page.getByRole("button", { name: "Fewer groups" }).click();
  await expect(group("C")).toBeHidden();
  await expect(group("A").getByRole("listitem")).toHaveCount(4);
  const [first, second] = await names("A").allTextContents();
  const target = await names("B").first().textContent();

  // Drop the first of group A above the first of group B.
  const handle = page.getByRole("button", {
    name: `Move ${first}`,
    exact: true,
  });
  await handle.scrollIntoViewIfNeeded();
  const from = (await handle.boundingBox())!;
  const to = (await group("B").getByRole("listitem").first().boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + 60, to.y + 30, { steps: 8 });
  await page.mouse.move(to.x + 60, to.y + 6, { steps: 3 });
  await page.screenshot({ path: "test-results/visual/groups-dragging.png" });
  await page.mouse.up();
  await expect(names("B").first()).toHaveText(first!);
  await expect(names("B").nth(1)).toHaveText(target!);
  await expect(names("A").first()).toHaveText(second!);

  // One down with the arrow keys. The handle keeps the focus.
  await handle.press("ArrowDown");
  await expect(names("B").nth(1)).toHaveText(first!);
  await expect(handle).toBeFocused();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(names("B").nth(1)).toHaveText(first!);
  await expect(names("A")).toHaveCount(3);

  await confirm(
    page,
    page.getByRole("button", { name: "Draw with these groups" }),
    "Make the draw",
  );
  // Still open after the draw, from the list this time.
  await expect(names("B")).toHaveCount(5);
  await page.getByLabel(`Group of ${first}`).selectOption({ label: "A" });
  await expect(names("A").nth(3)).toHaveText(first!);
  await expect(
    page.getByRole("heading", { name: "Losers bracket and final" }),
  ).toBeVisible();
});

test("draws a knockout by hand", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/competitions/new");
  await page.getByRole("button", { name: "Darts", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Hand cup");
  await page.getByLabel("Format", { exact: true }).selectOption("knockout");
  await page.getByRole("button", { name: "Create competition" }).click();
  const players = [
    "Anika Sultana",
    "Arif Chowdhury",
    "Dipto Roy",
    "Fahim Shahriar",
    "Farhana Mitu",
  ];
  for (const player of players)
    await page.getByRole("checkbox", { name: player }).check();
  await page.getByRole("button", { name: "Add 5 players" }).click();
  await page.getByRole("button", { name: "Draw by hand" }).click();
  const dialog = page.getByRole("dialog");
  const place = (match: number, side: "first" | "second") =>
    dialog.getByLabel(`Match ${match}, ${side} player`);
  const make = dialog.getByRole("button", { name: "Make the draw" });
  await expect(dialog.getByText("3 places stay empty.")).toBeVisible();
  await place(2, "first").selectOption({ label: "Farhana Mitu" });
  await place(2, "second").selectOption({ label: "Dipto Roy" });
  await place(1, "first").selectOption({ label: "Farhana Mitu (match 2)" });
  await expect(place(2, "first")).toHaveValue("");
  await expect(make).toBeDisabled();
  await dialog.getByRole("button", { name: "Fill the rest" }).click();
  await expect(dialog.getByText("Everyone has a place.")).toBeVisible();
  await page.screenshot({ path: "test-results/visual/hand-draw.png" });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.screenshot({ path: "test-results/visual/hand-draw-phone.png" });
  await make.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { name: "Bracket" })).toBeVisible();
  // Matches 3 and 4 get someone first, so the next free player comes here.
  await expect(
    page
      .getByRole("button", { name: /Farhana Mitu v Fahim Shahriar/ })
      .filter({ visible: true }),
  ).toBeVisible();
});

test("adds a player to one group of a groups and knockout", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/competitions/new");
  await page.getByRole("button", { name: "FIFA", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Own groups");
  await page.getByRole("button", { name: "Create competition" }).click();
  await page.getByRole("button", { name: "Add players to group C" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: "Joy Barua" }).check();
  await dialog.getByRole("button", { name: "Add 1 player" }).click();
  await expect(dialog).toBeHidden();
  const group = page.getByRole("region", { name: "Group C", exact: true });
  await expect(group.getByText("Joy Barua")).toBeVisible();
  await page.screenshot({
    path: "test-results/visual/own-groups.png",
    fullPage: true,
  });
});

test("fills the groups of a race by hand and swaps between full ones", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/competitions/new");
  await page
    .getByRole("button", { name: "Need for Speed", exact: true })
    .click();
  await page.getByLabel("Name", { exact: true }).fill("Night race");
  await expect(page.getByLabel("Who goes to the next round")).toHaveValue(
    "groups",
  );
  await expect(page.getByText("groups of 3, 8 go through")).toBeVisible();
  await expect(page.getByText("4 players", { exact: true })).toBeVisible();
  await page.locator("main form").screenshot({
    path: "test-results/visual/race-settings.png",
  });
  // A smaller one: two groups of two or three, then the final.
  await page.getByRole("button", { name: "Remove round 3" }).click();
  await page.getByRole("button", { name: "Remove round 2" }).click();
  await page.getByLabel("Round 1", { exact: true }).fill("2");
  await page.getByLabel("Most players in a group").fill("3");
  await page.getByRole("button", { name: "Create competition" }).click();

  const group = (name: string) =>
    page.getByRole("region", { name: `Group ${name}`, exact: true });
  const names = (name: string) =>
    group(name).locator("[data-entry] > span:nth-child(2)");
  const dialog = page.getByRole("dialog");
  const draw = page.getByRole("button", { name: "Draw with these groups" });
  for (const [name, players] of Object.entries({
    A: ["Anika Sultana", "Arif Chowdhury", "Dipto Roy"],
    B: ["Fahim Shahriar", "Farhana Mitu", "Imtiaz Alam"],
  })) {
    await expect(draw).toBeDisabled();
    await page
      .getByRole("button", { name: `Add players to group ${name}` })
      .click();
    for (const player of players)
      await dialog.getByRole("checkbox", { name: player }).check();
    // The group is full now.
    await expect(
      dialog.getByRole("checkbox", { name: "Joy Barua" }),
    ).toBeDisabled();
    if (name === "B")
      await expect(
        dialog.getByRole("checkbox", { name: "Dipto Roy" }),
      ).toBeHidden();
    await page.screenshot({ path: "test-results/visual/race-add.png" });
    await dialog.getByRole("button", { name: "Add 3 players" }).click();
    await expect(dialog).toBeHidden();
    await expect(names(name)).toHaveText(players);
  }
  await expect(
    page.getByRole("button", { name: /^Add players to/ }),
  ).toHaveCount(0);

  // Dropped on Farhana, Anika takes that place and Farhana comes back.
  const from = (await page
    .getByRole("button", { name: "Move Anika Sultana", exact: true })
    .boundingBox())!;
  const to = (await group("B").getByRole("listitem").nth(1).boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + 60, to.y + to.height - 8, { steps: 8 });
  await page.screenshot({ path: "test-results/visual/race-swap.png" });
  await page.mouse.up();
  await expect(names("B")).toHaveText([
    "Fahim Shahriar",
    "Anika Sultana",
    "Imtiaz Alam",
  ]);
  await expect(names("A")).toHaveText([
    "Farhana Mitu",
    "Arif Chowdhury",
    "Dipto Roy",
  ]);
  await page.waitForLoadState("networkidle");
  await confirm(page, draw, "Make the draw");
  await expect(
    page.getByRole("heading", { name: "Round 1 groups" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Move Anika Sultana", exact: true })
    .press("ArrowLeft");
  await expect(names("A").nth(1)).toHaveText("Anika Sultana");
  await expect(names("B").nth(1)).toHaveText("Arif Chowdhury");
});

test("adds and removes players and groups before and after the draw", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/competitions/new");
  await page.getByRole("button", { name: "FIFA", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Open cup");
  await page
    .getByLabel("Format", { exact: true })
    .selectOption("groups_knockout");
  await page.getByRole("button", { name: "Create competition" }).click();
  const boxes = page.getByRole("checkbox");
  await expect(boxes.nth(8)).toBeVisible();
  for (let index = 0; index < 8; index++) await boxes.nth(index).check();
  await page.getByRole("button", { name: "Add 8 players" }).click();
  const group = (letter: string) =>
    page.getByRole("region", { name: `Group ${letter}`, exact: true });
  const names = (letter: string) =>
    group(letter).locator("[data-entry] > span:nth-child(2)");
  await expect(names("B")).toHaveCount(4);
  const [a, b] = [
    await names("A").allTextContents(),
    await names("B").allTextContents(),
  ];

  // More players and more groups leave the others where they are.
  await boxes.first().check();
  await page.getByRole("button", { name: "Add 1 player" }).click();
  await expect(names("A")).toHaveCount(5);
  await page.getByRole("button", { name: "More groups" }).click();
  await expect(group("C")).toBeVisible();
  await expect(names("C")).toHaveCount(0);
  expect((await names("A").allTextContents()).slice(0, 4)).toEqual(a);
  expect(await names("B").allTextContents()).toEqual(b);

  // A deleted group gives its players to the others.
  await page.getByRole("button", { name: "Delete group A" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete group", exact: true })
    .click();
  await expect(group("C")).toBeHidden();
  expect((await names("A").allTextContents()).slice(0, 4)).toEqual(b);
  await expect(page.locator("[data-entry]")).toHaveCount(9);

  await confirm(
    page,
    page.getByRole("button", { name: "Draw with these groups" }),
    "Make the draw",
  );
  await expect(page.getByRole("heading", { name: "Bracket" })).toBeVisible();
  await page.screenshot({
    path: "test-results/visual/late-entries.png",
    fullPage: true,
  });
  const before = await names("B").count();
  await page.getByRole("button", { name: "Add players" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Group", { exact: true }).selectOption("Group B");
  const box = dialog.getByRole("checkbox").first();
  await box.check();
  await page.screenshot({ path: "test-results/visual/late-entries-add.png" });
  await dialog.getByRole("button", { name: "Add 1 player" }).click();
  await expect(names("B")).toHaveCount(before + 1);
  await group("B")
    .getByRole("button", { name: /^Remove/ })
    .last()
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  await expect(names("B")).toHaveCount(before);
  await page.setViewportSize({ width: 320, height: 800 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.screenshot({
    path: "test-results/visual/late-entries-320.png",
    fullPage: true,
  });
});

test("drags a player by touch to a group below the screen", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/competitions/new");
  await page.getByRole("button", { name: "Chess", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Touch cup");
  // Few and long groups, so that the second one is below the screen.
  await page.getByLabel("Choose the number of groups").uncheck();
  await page.getByLabel("Groups", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Create competition" }).click();
  await page.getByRole("button", { name: "Select all" }).click();
  await page.getByRole("button", { name: /^Add \d+ players/ }).click();
  await page.setViewportSize({ width: 390, height: 800 });
  const groupB = page.getByRole("region", { name: "Group B", exact: true });
  const handle = page
    .getByRole("region", { name: "Group A", exact: true })
    .getByRole("button", { name: /^Move/ })
    .first();
  const name = (await handle.getAttribute("aria-label"))!;
  await handle.scrollIntoViewIfNeeded();
  const box = (await handle.boundingBox())!;

  const session = await page.context().newCDPSession(page);
  const touch = (
    type: "touchStart" | "touchMove" | "touchEnd",
    ...touchPoints: { x: number; y: number }[]
  ) => session.send("Input.dispatchTouchEvent", { type, touchPoints });
  await touch("touchStart", { x: box.x + 20, y: box.y + 20 });
  // Held over the menu at the bottom, the page scrolls on.
  const finger = { x: 150, y: 750 };
  await touch("touchMove", { x: 150, y: 600 });
  await touch("touchMove", finger);
  await expect
    .poll(async () => (await groupB.boundingBox())!.y, { intervals: [30] })
    .toBeLessThan(finger.y - 100);
  await touch("touchEnd");
  await expect(groupB.getByRole("button", { name, exact: true })).toBeVisible();
});
