import { expect, test, type Page } from "@playwright/test";
import { openMatch, signIn } from "./helpers";

const FOLDER = "test-results/visual";
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

/** Problems a program can find. The pictures are for people. */
async function inspect(page: Page) {
  return page.evaluate(() => {
    const found: string[] = [];
    const extra = document.documentElement.scrollWidth - window.innerWidth;
    if (extra > 0) found.push(`scrolls sideways by ${extra}px`);
    if (document.querySelectorAll("h1").length !== 1)
      found.push("does not have exactly one main heading");
    const name = (element: Element) =>
      element.getAttribute("aria-label") ||
      element.getAttribute("aria-labelledby") ||
      element.textContent?.trim() ||
      element.getAttribute("title") ||
      element.querySelector("img[alt]:not([alt=''])");
    for (const element of document.querySelectorAll("a, button"))
      if (element.checkVisibility() && !name(element))
        found.push(`no name: ${element.outerHTML.slice(0, 120)}`);
    for (const field of document.querySelectorAll<HTMLInputElement>(
      "input:not([type=hidden]), select, textarea",
    ))
      if (
        field.checkVisibility() &&
        !field.labels?.length &&
        !field.getAttribute("aria-label")
      )
        found.push(`no label: ${field.outerHTML.slice(0, 120)}`);
    for (const image of document.querySelectorAll("img:not([alt])"))
      found.push(`no alt text: ${image.outerHTML.slice(0, 120)}`);
    const small = [...document.querySelectorAll("body *")].filter(
      (element) =>
        element.checkVisibility() &&
        [...element.childNodes].some(
          (node) => node.nodeType === 3 && node.textContent?.trim(),
        ) &&
        parseFloat(getComputedStyle(element).fontSize) < 12.9,
    );
    if (small.length)
      found.push(`text under 13px: ${small[0]!.outerHTML.slice(0, 120)}`);
    const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id);
    const twice = ids.find((id, index) => ids.indexOf(id) !== index);
    if (twice) found.push(`id used twice: ${twice}`);
    return found;
  });
}

const PAGES: [string, string][] = [
  ["home", "/"],
  ["competition", "/sports/fifa?competition=fifa-singles"],
  ["fifa-bracket", "/sports/fifa?competition=fifa-singles&view=bracket"],
  ["chess-standings", "/sports/chess?view=standings"],
  [
    "double-elimination",
    "/sports/chess?competition=chess-blitz-cup&view=bracket",
  ],
  ["nfs-leaderboard", "/sports/nfs?view=standings"],
  ["nfs-groups", "/sports/nfs?competition=nfs-group-cup&view=standings"],
  ["darts-scoreboard", "/sports/darts?competition=darts-knockdown"],
  ["schedule", "/schedule"],
  ["champions", "/champions"],
  ["admin-dashboard", "/admin"],
  ["admin-schedule", "/admin/schedule"],
  ["admin-participants", "/admin/participants"],
  ["admin-competition-new", "/admin/competitions/new"],
  ["admin-results", "/admin/results"],
  ["admin-settings", "/admin/settings?tab=display"],
];

for (const [device, viewport] of Object.entries({
  desktop: DESKTOP,
  phone: PHONE,
}))
  test(`pictures and layout checks on a ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await signIn(page);
    for (const [name, path] of PAGES) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      expect.soft(await inspect(page), name).toEqual([]);
      await page.screenshot({
        path: `${FOLDER}/${name}-${device}.png`,
        fullPage: true,
      });
    }
    await openMatch(page, "FIFA singles", "Arif Chowdhury v Imtiaz");
    expect.soft(await inspect(page), "score entry").toEqual([]);
    await page.screenshot({ path: `${FOLDER}/score-entry-${device}.png` });

    await page.goto("/admin/participants");
    await page.getByRole("button", { name: "Import CSV" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("CSV file").setInputFiles({
      name: "messy.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Full Name;Dept;Mail\nSHIRIN messy;q.a;shirin@example,com\nTidy Person;Web;\n",
      ),
    });
    expect.soft(await inspect(page), "import").toEqual([]);
    await page.screenshot({ path: `${FOLDER}/import-${device}.png` });
    await dialog.getByRole("button", { name: "How the AI" }).click();
    await expect(page.getByRole("tooltip")).toBeVisible();
    await page.screenshot({ path: `${FOLDER}/import-info-${device}.png` });
    await page.keyboard.press("Escape");
    await dialog.getByRole("button", { name: "Correct with AI" }).click();
    await expect(dialog.getByText("2 people found")).toBeVisible();
    expect.soft(await inspect(page), "import review").toEqual([]);
    await page.screenshot({ path: `${FOLDER}/import-review-${device}.png` });

    await page.goto("/sports/table-tennis?competition=table-tennis-singles");
    await page
      .getByRole("main")
      .getByRole("link", { name: /Rezaul/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/matches\//);
    expect.soft(await inspect(page), "match").toEqual([]);
    await page.screenshot({
      path: `${FOLDER}/table-tennis-match-${device}.png`,
      fullPage: true,
    });
  });

test("pictures of the television", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/display");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${FOLDER}/tv.png` });
});
