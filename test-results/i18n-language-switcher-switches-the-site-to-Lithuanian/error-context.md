# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: i18n.spec.ts >> language switcher switches the site to Lithuanian
- Location: tests/e2e/i18n.spec.ts:3:1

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
  3  | test("language switcher switches the site to Lithuanian", async ({ page }) => {
> 4  |   await page.goto("/");
     |              ^ Error: page.goto: Target page, context or browser has been closed
  5  |   await expect(page.getByRole("heading", { level: 1 })).toContainText(/print/i);
  6  |   await page.getByRole("button", { name: "LT" }).click();
  7  |   await page.waitForTimeout(800);
  8  |   await expect(page.getByRole("heading", { level: 1 })).toContainText(/Spauda/i);
  9  |   await expect(page.getByRole("link", { name: /Konfigūruoti užsakymą/ })).toBeVisible();
  10 | });
  11 | 
  12 | test("switcher persists across navigation", async ({ page }) => {
  13 |   await page.context().addCookies([
  14 |     { name: "locale", value: "lt", url: "http://127.0.0.1:3117" },
  15 |   ]);
  16 |   await page.goto("/login");
  17 |   await expect(page.getByRole("heading", { level: 1 })).toContainText(/Prisijungimas/i);
  18 | });
  19 | 
```