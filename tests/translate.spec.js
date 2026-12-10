import { test, expect, openApp, openBook, wordPoint, pressAt, BOOKS, MOCK_TR } from "./helpers.js";

/* 3. Բառի վրա սեղմել/հպել → #pop, բառը #pWord-ում, կեղծ թարգմանությունը #pTr-ում */
const CASES = [
  ["PDF", BOOKS.pdf, "Reading"],
  ["EPUB", BOOKS.epub, "quick"],
  ["TXT", BOOKS.txt, "lighthouse"],
];
for (const [name, file, word] of CASES)
  test(`3. ${name}: click/tap a word opens the popup with the mocked translation`, async ({ page, hasTouch, errors }) => {
    await openApp(page);
    await openBook(page, file);
    await pressAt(page, hasTouch, await wordPoint(page, word));
    await expect(page.locator("#pop")).toHaveClass(/\bshow\b/);
    await expect(page.locator("#pWord")).toHaveText(word);
    await expect(page.locator("#pTr")).toHaveText(MOCK_TR);
    expect(errors).toEqual([]);
  });
