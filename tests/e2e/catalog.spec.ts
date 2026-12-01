import { test, expect } from "playwright/test";

test("catalog lists products and links to configurators", async ({ page }) => {
  await page.goto("/order");
  await expect(page.getByText(/flyers/i).first()).toBeVisible();
  await expect(page.getByText(/stickers/i).first()).toBeVisible();
  await expect(page.getByText(/banners/i).first()).toBeVisible();

  const flyerLink = page.getByRole("link", { name: /flyers/i }).first();
  await flyerLink.click();
  await expect(page).toHaveURL(/\/products\/flyers\/order$/);
});

test("all catalog links resolve to a configurator", async ({ page }) => {
  await page.goto("/order");
  const links = page.locator("a[href^='/products/']");
  const count = await links.count();
  expect(count).toBeGreaterThanOrEqual(8);
  for (let i = 0; i < count; i++) {
    const href = await links.nth(i).getAttribute("href");
    const res = await page.request.get(href!);
    expect(res.status(), href!).toBe(200);
  }
});
