import { expect, test } from "@playwright/test";

test("renders the new brand mark and serves both install icon variants", async ({ page }) => {
  await page.goto("./");
  const mark = page.locator(".welcome-copy .brand-mark img");
  await expect(mark).toBeVisible();
  await expect.poll(() => mark.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  const favicon = await page.locator('link[rel="icon"]').getAttribute("href");
  expect(favicon).toBeTruthy();
  const homeIcon = await page.request.get(new URL(favicon!, page.url()).href);
  expect(homeIcon.ok()).toBe(true);
  expect(await homeIcon.text()).toContain("#dfab52");

  const manifest = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(manifest).toBeTruthy();
  const response = await page.request.get(new URL(manifest!, page.url()).href);
  expect(response.ok()).toBe(true);
  const { icons } = await response.json();
  expect(icons.map(({ purpose }: { purpose: string }) => purpose)).toEqual(["any", "maskable"]);
  const mask = await page.request.get(new URL(icons[1].src, response.url()).href);
  expect(mask.ok()).toBe(true);
  expect(await mask.text()).toContain("#dfab52");
});
