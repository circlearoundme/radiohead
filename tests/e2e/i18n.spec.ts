import { test, expect } from "playwright/test";

test("language switcher switches the site to Lithuanian", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/print/i);
  await page.getByRole("button", { name: "LT" }).click();
  await page.waitForTimeout(800);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Spauda/i);
  await expect(page.getByRole("link", { name: /Konfigūruoti užsakymą/ })).toBeVisible();
});

test("switcher persists across navigation", async ({ page }) => {
  await page.context().addCookies([
    { name: "locale", value: "lt", url: "http://127.0.0.1:3117" },
  ]);
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Prisijungimas/i);
});
