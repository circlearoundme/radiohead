import { test, expect } from "playwright/test";

test("the bar keeps two destinations and the drawer keeps the rest", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  // Products and Track an order are the two exceptions: they stay in the bar.
  const nav = page.getByRole("navigation", { name: "Menu" });
  await expect(nav.getByRole("link", { name: "Products" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Track an order" })).toBeVisible();

  // The drawer is the pattern at every width now, so the button is offered here.
  const toggle = nav.getByRole("button", { name: "Menu" });
  await expect(toggle).toBeVisible();

  // The two settings are not in the bar any more.
  await expect(nav.getByRole("button", { name: "Toggle dark mode" })).toHaveCount(0);
  await expect(nav.getByRole("button", { name: "LT" })).toHaveCount(0);

  // They are inside the drawer, with the account links and the order CTA.
  await toggle.click();
  const panel = page.locator("#site-nav-drawer");
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("button", { name: "LT" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Toggle dark mode" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Start an order" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(panel).not.toBeVisible();
});

test("the drawer spans the phone viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");

  // The two bar destinations collapse into the drawer on a phone, so the button
  // is the only navigation control on screen.
  await page.getByRole("button", { name: "Menu" }).click();

  const panel = page.locator("#site-nav-drawer");
  await expect(panel).toBeVisible();
  // The panel must cover the viewport height and hug the right edge: it renders
  // through a portal, outside the backdrop-blur header (which would otherwise
  // crush it into a 68px strip), and it slides in from x:100% over 320ms, so the
  // box is measured once the slide has settled rather than mid-flight.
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
  await expect(panel.getByRole("link", { name: "Start an order" })).toBeVisible();

  await page.keyboard.press("Escape");
  // The panel stays mounted (preloaded) and hides when closed.
  await expect(panel).not.toBeVisible();
});
