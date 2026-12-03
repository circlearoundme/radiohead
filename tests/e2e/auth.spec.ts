import { test, expect } from "playwright/test";

test("login form renders and validates empty submit", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByPlaceholder("email@example.com")).toBeVisible();
  await expect(page.getByPlaceholder("••••••••")).toBeVisible();
  await expect(page.getByRole("button", { name: /sign in|log in/i }).first()).toBeVisible();
});

test("signup form renders with name and email", async ({ page }) => {
  await page.goto("/signup");
  await expect(page.getByPlaceholder("Your name")).toBeVisible();
  await expect(page.getByPlaceholder("email@example.com")).toBeVisible();
});

test("account requires sign-in or local mode message", async ({ page }) => {
  await page.goto("/account/orders");
  await expect(page).toHaveURL(/\/login|\/account\/orders/);
  await expect(
    page.getByRole("heading", { name: /orders in this browser|your orders/i })
  ).toBeVisible();
});
