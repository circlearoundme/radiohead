# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: configurator.spec.ts >> upload is gated until required options are chosen
- Location: tests/e2e/configurator.spec.ts:8:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator:  getByText(/to enable the artwork upload/i)
Expected: visible
Received: hidden
Timeout:  5000ms

Call log:
  - Expect "toBeVisible" getByText(/to enable the artwork upload/i) with timeout 5000ms
  - waiting for getByText(/to enable the artwork upload/i)
    13 × locator resolved to <p class="mt-3 text-sm text-muted-foreground">…</p>
       - unexpected value "hidden"

```

```yaml
- banner:
  - link "Print Hub":
    - /url: /
  - navigation:
    - link "Products":
      - /url: /order
    - link "Track an order":
      - /url: /orders/demo
    - link "Sign in":
      - /url: /login
    - button "Toggle dark mode"
    - group "Language":
      - button "EN"
      - button "LT"
    - link "Start an order":
      - /url: /order
- main:
  - link "← Products":
    - /url: /order
  - heading "Flyers." [level=1]
  - paragraph: Single or double-sided flyers on silk or recycled stock. Prices include full colour printing on both sides.
  - paragraph: from €0.08 per piece
  - group "Size":
    - text: Size
    - radiogroup "Size":
      - radio "A6 · 105 × 148 mm" [checked]
      - text: A6 · 105 × 148 mm
      - radio "A5 · 148 × 210 mm"
      - text: A5 · 148 × 210 mm
      - radio "A4 · 210 × 297 mm"
      - text: A4 · 210 × 297 mm
      - radio "Custom size"
      - text: Custom size
  - group "Paper stock *":
    - text: Paper stock *
    - radiogroup "Paper stock":
      - radio "135 g silk included"
      - text: 135 g silk included
      - radio "250 g silk + €0.03"
      - text: 250 g silk + €0.03
      - radio "300 g recycled + €0.05"
      - text: 300 g recycled + €0.05
  - group "Finish *":
    - text: Finish *
    - radiogroup "Finish":
      - radio "Uncoated included"
      - text: Uncoated included
      - radio "Matte lamination + €0.02"
      - text: Matte lamination + €0.02
      - radio "Gloss lamination + €0.02"
      - text: Gloss lamination + €0.02
  - group "Quantity":
    - text: Quantity
    - spinbutton: "250"
    - radio "1+ = €0.22/unit"
    - text: 1+ = €0.22/unit
    - radio "25+ = €0.16/unit"
    - text: 25+ = €0.16/unit
    - radio "100+ = €0.10/unit"
    - text: 100+ = €0.10/unit
    - radio "500+ = €0.08/unit"
    - text: 500+ = €0.08/unit
  - group "Turnaround":
    - text: Turnaround
    - radiogroup "Turnaround":
      - radio "Standard" [checked]
      - text: Standard
      - radio "Express (+35%)"
      - text: Express (+35%)
  - group "Delivery":
    - text: Delivery
    - radiogroup "Delivery":
      - radio "Pickup free" [checked]
      - text: Pickup free
      - radio "Courier delivery + €9.00"
      - text: Courier delivery + €9.00
  - group "Artwork":
    - text: Artwork
    - paragraph: Choose Paper stock, Finish to enable the artwork upload.
  - complementary:
    - heading "Order summary" [level=2]
    - term: Size
    - definition: A6 · 105 × 148 mm
    - term: Paper stock
    - definition: —
    - term: Finish
    - definition: —
    - term: Quantity
    - definition: "250"
    - term: Turnaround
    - definition: Standard
    - text: Estimate —
    - paragraph: Estimate only. The final price is confirmed before payment.
- contentinfo:
  - text: PrintHub
  - link "Samples":
    - /url: /samples
  - link "Templates":
    - /url: /templates
  - link "Imprint":
    - /url: /legal/imprint
  - link "Privacy":
    - /url: /legal/privacy
  - link "Terms":
    - /url: /legal/terms
- alert
- dialog "Cookie notice":
  - paragraph:
    - text: "We use only functional cookies: your language and, if you sign in, your session. No tracking, no advertising."
    - link "Privacy policy":
      - /url: /legal/privacy
  - button "Understood"
```

# Test source

```ts
  1  | import { test, expect } from "playwright/test";
  2  | import { configureFlyers } from "./helpers";
  3  | 
  4  | test.beforeEach(async ({ page }) => {
  5  |   await page.goto("/products/flyers/order");
  6  | });
  7  | 
  8  | test("upload is gated until required options are chosen", async ({ page }) => {
> 9  |   await expect(page.getByText(/to enable the artwork upload/i)).toBeVisible();
     |                                                                 ^ Error: expect(locator).toBeVisible() failed
  10 |   await configureFlyers(page);
  11 |   await expect(page.getByText(/Drop artwork here or click to browse/i)).toBeVisible();
  12 | });
  13 | 
  14 | test("estimate updates when quantity changes", async ({ page }) => {
  15 |   await configureFlyers(page);
  16 |   const estimate = page
  17 |     .getByText(/€/)
  18 |     .filter({ hasText: /^\€[\d.,]+$/ });
  19 |   await expect(estimate.first()).toBeVisible();
  20 |   const before = await estimate.first().textContent();
  21 | 
  22 |   await page.getByRole("radio", { name: /500\+/ }).check();
  23 |   await page.waitForTimeout(600);
  24 |   const after = await estimate.first().textContent();
  25 |   expect(after).toBeTruthy();
  26 |   if (before) expect(after).not.toBe(before);
  27 | });
  28 | 
  29 | test("express turnaround increases the estimate", async ({ page }) => {
  30 |   await configureFlyers(page);
  31 |   const estimate = page.getByText(/^€[\d.,]+$/).first();
  32 |   await expect(estimate).toBeVisible();
  33 |   const before = await estimate.textContent();
  34 | 
  35 |   await page.getByRole("radio", { name: /Express \(\+35%\)/ }).check();
  36 |   await page.waitForTimeout(600);
  37 |   const after = await estimate.textContent();
  38 |   expect(Number(after?.replace(/[^\d]/g, ""))).toBeGreaterThan(
  39 |     Number(before?.replace(/[^\d]/g, ""))
  40 |   );
  41 | });
  42 | 
  43 | test("custom size requires valid dimensions", async ({ page }) => {
  44 |   await configureFlyers(page);
  45 |   await page.getByRole("radio", { name: /Custom size/i }).check();
  46 |   await expect(
  47 |     page.getByText(/Enter a valid custom size/i)
  48 |   ).toBeVisible();
  49 |   await page.getByPlaceholder("Width (mm)").fill("200");
  50 |   await page.getByPlaceholder("Height (mm)").fill("300");
  51 |   await expect(
  52 |     page.getByText(/Drop artwork here or click to browse/i)
  53 |   ).toBeVisible();
  54 | });
  55 | 
  56 | test("review shows summary, terms gate the submit", async ({ page }) => {
  57 |   await configureFlyers(page);
  58 |   const file = page.locator("input[type=file]");
  59 |   await file.setInputFiles({
  60 |     name: "art.png",
  61 |     mimeType: "image/png",
  62 |     buffer: Buffer.from(
  63 |       "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  64 |       "base64"
  65 |     ),
  66 |   });
  67 |   await expect(page.getByText("art.png").first()).toBeVisible();
  68 |   const place = page.getByRole("button", { name: /^Place order$/ });
  69 |   await expect(place).toBeDisabled();
  70 |   await page
  71 |     .getByRole("checkbox")
  72 |     .check();
  73 |   await expect(place).toBeEnabled();
  74 | });
  75 | 
```