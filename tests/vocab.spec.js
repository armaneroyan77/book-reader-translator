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
