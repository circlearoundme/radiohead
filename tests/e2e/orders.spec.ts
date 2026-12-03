import { test, expect } from "playwright/test";
import { configureFlyers } from "./helpers";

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

test("guest order is kept in the browser in unconfigured mode", async ({ page }) => {
  await page.goto("/products/flyers/order");
  await configureFlyers(page);
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "guest-art.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        "base64"
      ),
    });
  await expect(page.getByText(/uploaded ·/).first()).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^Place order$/ }).click();
  await expect(page).toHaveURL(/\/account\/orders\//, { timeout: 10000 });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.goto("/account/orders");
  await expect(page.getByText(/Orders in this browser/i)).toBeVisible();
  await expect(page.getByText("guest-art.png")).toBeHidden();
  const first = page.getByRole("link").filter({ hasText: /×/ }).first();
  await expect(first).toBeVisible();
  await first.click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
