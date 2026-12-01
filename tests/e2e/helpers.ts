import { expect, type Page } from "playwright/test";

export async function configureFlyers(page: Page) {
  await page.getByRole("radio", { name: /A5 · 148 × 210 mm/ }).check();
  await page.getByRole("radio", { name: /250 g silk/ }).check();
  await page.getByRole("radio", { name: /Uncoated/ }).check();
  await page.getByRole("radio", { name: /Standard/ }).check();
}
