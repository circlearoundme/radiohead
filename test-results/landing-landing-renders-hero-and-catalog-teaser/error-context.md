# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: landing.spec.ts >> landing renders hero and catalog teaser
- Location: tests/e2e/landing.spec.ts:3:1

# Error details

```
Error: page.goto: Target page, context or browser has been closed
Call log:
  - navigating to "http://127.0.0.1:3146/", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from "playwright/test";
  2  | 
  3  | test("landing renders hero and catalog teaser", async ({ page }) => {
> 4  |   await page.goto("/");
     |              ^ Error: page.goto: Target page, context or browser has been closed
  5  |   await expect(
  6  |     page.getByRole("heading", { level: 1, name: /print/i }).or(
  7  |       page.getByRole("heading", { level: 1 })
  8  |     )
  9  |   ).toBeVisible();
  10 |   await expect(page.getByText(/flyers/i).first()).toBeVisible();
  11 | });
  12 | 
  13 | test("quick estimate computes a price", async ({ page }) => {
  14 |   await page.goto("/");
  15 |   await expect(page.getByText("Instant estimate").first()).toBeVisible();
  16 |   await expect(page.getByText(/€/).first()).toBeVisible();
  17 | });
  18 | 
  19 | test("faq accordion opens an answer", async ({ page }) => {
  20 |   await page.goto("/");
  21 |   const question = page.getByText("When is my card actually charged?").first();
  22 |   await question.scrollIntoViewIfNeeded();
  23 |   await question.click();
  24 |   const details = page.locator("details", { hasText: "When is my card actually charged?" });
  25 |   await expect(details).toHaveAttribute("open", "");
  26 |   await expect(details.getByText(/capture happens only/i)).toBeVisible();
  27 | });
  28 | 
  29 | test("footer has contact block", async ({ page }) => {
  30 |   await page.goto("/");
  31 |   await expect(page.getByRole("contentinfo").first()).toContainText(/printhub/i);
  32 | });
  33 | 
```