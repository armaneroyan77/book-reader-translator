import { test, expect, openApp, openBook, BOOKS } from "./helpers.js";

test("1. app loads with no console errors or page errors", async ({ page, errors }) => {
  await openApp(page);
  await expect(page.locator("#book .bk")).toContainText(/\S/);
  await page.waitForTimeout(500); // ուշացած սխալների համար
  expect(errors).toEqual([]);
});

test.describe("2. each format renders via the file input", () => {
  test("PDF: text layer has spans", async ({ page, errors }) => {
    await openApp(page);
    await openBook(page, BOOKS.pdf);
    await expect(page.locator("#book .textLayer span").filter({ hasText: "Reading books" })).toHaveCount(1);
    await expect(page.locator("#pgTot")).toHaveText("5");
    expect(errors).toEqual([]);
  });

  test("EPUB: chapter text visible in #book", async ({ page, errors }) => {
    await openApp(page);
    await openBook(page, BOOKS.epub);
    await expect(page.locator("#book")).toContainText("The quick brown fox jumps over the lazy dog.");
    await expect(page.locator("#book .bk")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("TXT: text visible in #book", async ({ page, errors }) => {
    await openApp(page);
    await openBook(page, BOOKS.txt);
    await expect(page.locator("#book")).toContainText("The lighthouse keeper");
    await expect(page.locator("#book .bk")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
