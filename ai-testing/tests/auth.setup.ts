import { test as setup, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const authFile = path.resolve(__dirname, '../../auth/erpqa.storageState.json');

setup('authenticate to Rednote ERP QA', async ({ page }) => {
  const erpUrl = process.env.ERP_URL || 'https://erpqa.rednote.in';
  const username = process.env.ERP_USER || 'erpqa@gmail.com';
  const password = process.env.ERP_PASS || 'erpqa@gmail.com';

  fs.mkdirSync(path.dirname(authFile), { recursive: true });

  await page.goto(erpUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => {});

  // Try common login input patterns cleanly
  const userInput = page
    .locator(
      'input[type="email"], input[name*="user" i], input[name*="email" i], input[placeholder*="email" i], input[placeholder*="user" i], input[formcontrolname*="email" i], input[formcontrolname*="user" i], input[type="text"]'
    )
    .first();

  const passInput = page.locator('input[type="password"]').first();

  // If already logged in (e.g. session active), skip login form
  if (await passInput.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await expect(userInput).toBeVisible({ timeout: 10_000 });
    await userInput.fill(username);
    await passInput.fill(password);

    const submitBtn = page
      .locator(
        'button[type="submit"], button:has-text("Login"), button:has-text("Sign In"), button:has-text("Submit"), input[type="submit"]'
      )
      .first();
    await submitBtn.click();
  }

  // Wait until ERP sidebar / main shell appears (e.g., Dashboard / Store menu)
  await expect(
    page.locator('text=/Dashboard|Store|Material Out/i').first()
  ).toBeVisible({ timeout: 30_000 });

  await page.waitForLoadState('networkidle').catch(() => {});
  await page.context().storageState({ path: authFile });

  console.log(`Saved ERP auth storageState to ${authFile}`);
});
