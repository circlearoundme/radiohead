import { test, expect } from "playwright/test";

test("nav drawer spans the viewport on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.getByRole("button", { name: "Menu" }).click();
  const panel = page.locator("#site-nav-drawer");
  await expect(panel).toBeVisible();
  // The panel must cover the viewport height and hug the right edge -- it
  // renders through a portal, outside the backdrop-blur header (which would
  // otherwise crush it into a 68px strip). It also animates in from x:100%
  // over 320ms, so the box is measured once the slide has settled rather than
  // mid-flight.
  await expect
    .poll(
      async () => {
        const box = await panel.boundingBox();
        return box ? Math.round(box.x + box.width) : -1;
      },
      { timeout: 3000 },
    )
    .toBe(1440);
  const box = (await panel.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(880);
  await expect(page.getByText("Start an order")).toBeVisible();
  await page.keyboard.press("Escape");
  // The panel stays mounted (preloaded) and hides when closed.
  await expect(panel).not.toBeVisible();
});
