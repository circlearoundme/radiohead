import { test, expect } from "playwright/test";

test("language switcher switches the site to Lithuanian", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/print/i);
  // The switcher is in the header from `lg` up (the default viewport is 1280),
  // and in the drawer below it. It used to be the drawer at every width.
  await page.getByRole("button", { name: "LT" }).click();
  // Wait for the navigation itself rather than a fixed delay: if the router
  // does not move, the failure should say so instead of "wrong heading".
  await page.waitForURL(/\/lt$/, { timeout: 10_000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Spauda/i);
  // The hero's primary CTA (`landing.ctaPrimary`), in Lithuanian.
  await expect(
    page.getByRole("link", { name: /Gaukite kainą akimirksniu/ }),
  ).toBeVisible();
});

test("switcher persists across navigation", async ({ page }) => {
  await page.context().addCookies([
    { name: "locale", value: "lt", url: "http://127.0.0.1:3117" },
  ]);
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Prisijungimas/i);
});
