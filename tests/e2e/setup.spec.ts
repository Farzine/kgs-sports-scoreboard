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
  await dialog.getByRole("button", { name: "Add participant" }).click();
  await expect(page.getByText("Zubair Test was added")).toBeVisible();
  await expect(dialog.getByLabel("Name")).toHaveValue("");
  await dialog.getByRole("button", { name: "Done" }).click();

  await page.getByRole("button", { name: "Import CSV" }).click();
  await dialog.getByLabel("CSV file").setInputFiles({
    name: "people.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "name,department,team\nYasmin Import,QA,Red kites\nZubair Test,Web,\n",
    ),
  });
  await dialog.getByRole("button", { name: "Import" }).click();
  await expect(
    dialog.getByText("1 person added, 1 line skipped"),
  ).toBeVisible();
  await expect(dialog.getByText(/Zubair Test is already/)).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();

  await page.getByRole("searchbox").fill("red kites");
  await expect(page).toHaveURL(/q=red/);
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
    dialog.getByText("name,department,email,team,status"),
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

  await page.goto("/admin/schedule");
  await page.getByRole("button", { name: "Fill in times" }).click();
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
