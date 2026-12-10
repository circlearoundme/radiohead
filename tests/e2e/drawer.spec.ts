import { test, expect } from "playwright/test";

test("the header carries navigation and settings on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  // Destinations, the language switcher and the theme toggle used to be inside
  // the drawer at every width. On a wide screen they are in the bar.
  const nav = page.getByRole("navigation", { name: "Menu" });
  await expect(nav.getByRole("link", { name: "Products" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Track an order" })).toBeVisible();
  await expect(nav.getByRole("button", { name: "LT" })).toBeVisible();
  await expect(nav.getByRole("button", { name: "Toggle dark mode" })).toBeVisible();

  // The drawer is the small-screen pattern, so its toggle is not offered here.
  await expect(nav.getByRole("button", { name: "Menu" })).toBeHidden();
});

test("the drawer spans the phone viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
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
    .toBe(390);
  const box = (await panel.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(820);
  await expect(page.getByText("Start an order")).toBeVisible();

  await page.keyboard.press("Escape");
  // The panel stays mounted (preloaded) and hides when closed.
  await expect(panel).not.toBeVisible();
});
