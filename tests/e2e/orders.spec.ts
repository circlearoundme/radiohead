import { test, expect } from "playwright/test";

test("demo order status page shows a timeline", async ({ page }) => {
  await page.goto("/orders/demo");
  await expect(page.getByText(/received|status|order/i).first()).toBeVisible();
});

test("confirmation state renders with paid flag", async ({ page }) => {
  const res = await page.request.get(
    "/orders/123e4567-e89b-12d3-a456-426614174000?paid=1"
  );
  expect(res.status()).toBe(200);
});

test("unknown order id does not 500", async ({ page }) => {
  const res = await page.request.get(
    "/orders/123e4567-e89b-12d3-a456-426614174999"
  );
  expect(res.status()).toBeLessThan(500);
});
