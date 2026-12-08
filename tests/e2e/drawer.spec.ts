import { test, expect } from "playwright/test";

test("nav drawer spans the viewport on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.getByRole("button", { name: "Menu" }).click();
  const panel = page.locator("#site-nav-drawer");
  await expect(panel).toBeVisible();
  const box = (await panel.boundingBox())!;
  // The panel must cover the viewport height and hug the right edge -- it
  // renders through a portal, outside the backdrop-blur header (which would
  // otherwise crush it into a 68px strip).
  expect(box.height).toBeGreaterThanOrEqual(880);
  expect(Math.round(box.x + box.width)).toBe(1440);
  await expect(page.getByText("Start an order")).toBeVisible();
  await page.keyboard.press("Escape");
  // The panel stays mounted (preloaded) and hides when closed.
  await expect(panel).not.toBeVisible();
});
