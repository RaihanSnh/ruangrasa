import { expect, test } from "@playwright/test";

test("public cafe discovery opens the catalog and fits a phone viewport",async({page})=>{
  await page.goto("/");
  await expect(page.getByRole("heading",{name:/temukan kafe/i})).toBeVisible();
  await page.getByRole("link",{name:/jelajahi kafe/i}).first().click();
  await expect(page).toHaveURL(/\/cafes$/);
  await expect(page.getByRole("heading",{name:/cari kafe/i})).toBeVisible({timeout:20000});
  await page.setViewportSize({width:390,height:844});
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("registration offers customer and cafe admin account paths",async({page})=>{
  await page.goto("/register");
  await expect(page.getByRole("heading",{name:/buat akun baru/i})).toBeVisible();
  await expect(page.getByRole("radio",{name:/pelanggan/i})).toBeVisible();
  await expect(page.getByRole("radio",{name:/admin kafe/i})).toBeVisible();
});
