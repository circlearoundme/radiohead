import { test, expect } from "playwright/test";
import { configureFlyers } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.goto("/products/flyers/order");
});

test("upload is gated until required options are chosen", async ({ page }) => {
  await expect(page.getByText(/to enable the artwork upload/i)).toBeVisible();
  await configureFlyers(page);
  await expect(page.getByText(/Drop artwork here or click to browse/i)).toBeVisible();
});

test("estimate updates when quantity changes", async ({ page }) => {
  await configureFlyers(page);
  const summary = page.getByRole("button", { name: /Place order|Review|Continue/ }).first();
  const estimate = page
    .getByText(/€/)
    .filter({ hasText: /^\€[\d.,]+$/ });
  await expect(estimate.first()).toBeVisible();
  const before = await estimate.first().textContent();

  await page.getByRole("radio", { name: /500\+/ }).check();
  await page.waitForTimeout(600);
  const after = await estimate.first().textContent();
  expect(after).toBeTruthy();
  if (before) expect(after).not.toBe(before);
});

test("express turnaround increases the estimate", async ({ page }) => {
  await configureFlyers(page);
  const estimate = page.getByText(/^€[\d.,]+$/).first();
  await expect(estimate).toBeVisible();
  const before = await estimate.textContent();

  await page.getByRole("radio", { name: /Express \(\+35%\)/ }).check();
  await page.waitForTimeout(600);
  const after = await estimate.textContent();
  expect(Number(after?.replace(/[^\d]/g, ""))).toBeGreaterThan(
    Number(before?.replace(/[^\d]/g, ""))
  );
});

test("custom size requires valid dimensions", async ({ page }) => {
  await configureFlyers(page);
  await page.getByRole("radio", { name: /Custom size/i }).check();
  await expect(
    page.getByText(/Enter a valid custom size/i)
  ).toBeVisible();
  await page.getByPlaceholder("Width (mm)").fill("200");
  await page.getByPlaceholder("Height (mm)").fill("300");
  await expect(
    page.getByText(/Drop artwork here or click to browse/i)
  ).toBeVisible();
});

test("review shows summary, terms gate the submit", async ({ page }) => {
  await configureFlyers(page);
  const file = page.locator("input[type=file]");
  await file.setInputFiles({
    name: "art.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64"
    ),
  });
  await expect(page.getByText("art.png").first()).toBeVisible();
  const place = page.getByRole("button", { name: /^Place order$/ });
  await expect(place).toBeDisabled();
  await page
    .getByRole("checkbox")
    .check();
  await expect(place).toBeEnabled();
});
