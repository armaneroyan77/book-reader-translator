import fs from "node:fs";
import { test, expect, openApp, openBook, wordPoint, pressAt, BOOKS, MOCK_TR } from "./helpers.js";

/* 6. «Պահել» → «Իմ բառերը» և հաշվիչը, CSV արտահանում */
test("6. save a word, counter increments, CSV export contains it", async ({ page, hasTouch, isMobile, errors }) => {
  await openApp(page);
  await openBook(page, BOOKS.epub);
  const counter = page.locator(isMobile ? "#cnt2" : "#cnt");
  await expect(counter).toHaveText("0");
  await pressAt(page, hasTouch, await wordPoint(page, "quick"));
  await expect(page.locator("#pTr")).toHaveText(MOCK_TR);
  await page.locator("#pSave").click();
  await expect(page.locator("#pSave")).toHaveClass(/\bon\b/);
  await expect(counter).toHaveText("1");
  await page.locator("#popX").click();
  // հեռախոսում «Իմ բառերը»-ը header-ի կոճակն է (#mWords), desktop-ում՝ toolbar-ի (#listBtn)
  await page.locator(isMobile ? "#mWords" : "#listBtn").click();
  await expect(page.locator("#listDlg")).toHaveClass(/\bshow\b/);
  await expect(page.locator("#wl li").first()).toContainText("quick");
  await expect(page.locator("#wl li").first()).toContainText(MOCK_TR);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("#exportCsv").click()]);
  expect(dl.suggestedFilename()).toBe("im-barery.csv");
  const csv = fs.readFileSync(await dl.path(), "utf8");
  expect(csv).toContain('"quick"');
  expect(csv).toContain(MOCK_TR);
  expect(errors).toEqual([]);
});

/* CSV formula injection. գրքից եկած արժեքները, որ սկսվում են = + - @ tab-ով (նաև սկզբի բացատներից հետո),
   պետք է ստանան «'», որ Excel-ը/LibreOffice-ը դրանք բանաձև չհամարի։ Սովորական բառը չի փոխվում։ */
test("6b. CSV export neutralizes formula-like cells", async ({ page, isMobile }) => {
  const BAD = ["=1+1", "+SUM(A1)", "-2", "@x", "\t=x", "  =x"];
  const words = [
    ...BAD.map((v) => ({ w: v, k: v.trim().toLowerCase(), tr: v, lang: "Armenian", book: v, ctx: v })),
    { w: "quick", k: "quick", tr: "արագ", lang: "Armenian", book: "Test Book", ctx: "The quick fox" },
  ];
  await page.addInitScript((w) => localStorage.setItem("bt-words", JSON.stringify(w)), words);
  await openApp(page);
  await page.locator(isMobile ? "#mWords" : "#listBtn").click();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("#exportCsv").click()]);
  const csv = fs.readFileSync(await dl.path(), "utf8");
  expect(csv.charCodeAt(0)).toBe(0xfeff); // BOM-ը մնացել է
  const rows = csv.slice(1).split("\r\n").map((r) => r.split(";"));
  expect(rows).toHaveLength(words.length);
  // սյուները՝ բառ; թարգմանություն; համատեքստ; գիրք (փոխված չէ)
  BAD.forEach((v, i) => {
    expect(rows[i], `row for ${JSON.stringify(v)}`).toEqual(Array(4).fill(`"'${v}"`));
  });
  expect(rows[BAD.length]).toEqual(['"quick"', '"արագ"', '"The quick fox"', '"Test Book"']);
});
