import { test, expect } from "playwright/test";

test("landing renders hero and catalog teaser", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: /print/i }).or(
      page.getByRole("heading", { level: 1 })
    )
  ).toBeVisible();
  await expect(page.getByText(/flyers/i).first()).toBeVisible();
});

test("quick estimate computes a price", async ({ page }) => {
  await page.goto("/");
  // The card renders `landing.estimatorTitle`; `landing.estimatorKicker`
  // ("Instant estimate") is defined in both dictionaries but rendered nowhere.
  await expect(page.getByText("Curious what it costs?").first()).toBeVisible();
  await expect(page.getByText(/€/).first()).toBeVisible();
});

test("faq accordion opens an answer", async ({ page }) => {
  await page.goto("/");
  const question = page.getByText("When is my card actually charged?").first();
  await question.scrollIntoViewIfNeeded();
  await question.click();
  const details = page.locator("details", { hasText: "When is my card actually charged?" });
  await expect(details).toHaveAttribute("open", "");
  await expect(details.getByText(/capture happens only/i)).toBeVisible();
});

test("footer has contact block", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("contentinfo").first()).toContainText(/printhub/i);
});
