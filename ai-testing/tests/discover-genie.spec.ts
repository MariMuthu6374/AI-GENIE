import { test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

test('discover Sales Order route and list API', async ({ page }) => {
  const apiCalls: Array<{ url: string; method: string; status: number; reqBody?: string; resPreview?: string }> = [];

  page.on('response', async (res) => {
    const req = res.request();
    if (req.resourceType() !== 'fetch' && req.resourceType() !== 'xhr') return;
    const url = res.url();
    if (!url.includes('/API/')) return;
    let reqBody: string | undefined;
    let resPreview: string | undefined;
    try { reqBody = req.postData()?.slice(0, 600); } catch {}
    try { resPreview = (await res.text()).slice(0, 1200); } catch {}
    apiCalls.push({ url, method: req.method(), status: res.status(), reqBody, resPreview });
  });

  const erpUrl = process.env.ERP_URL || 'https://erpqa.rednote.in';
  await page.goto(erpUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(1000);

  // Expand Sales menu in sidebar and click Sales Order
  const salesMenu = page.locator('.al-sidebar a:has-text("Sales"), .al-sidebar span:has-text("Sales")').first();
  await salesMenu.click();
  await page.waitForTimeout(400);
  await page.locator('.al-sidebar a:has-text("Sales Order")').first().click();
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(2000);

  const outPath = path.resolve(__dirname, '../../reports/sales-order-discovery.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        currentUrl: page.url(),
        apiCalls: apiCalls.filter((c) => c.url.toLowerCase().includes('salesorder') || c.url.toLowerCase().includes('order')),
        allApiUrls: apiCalls.map((c) => `${c.method} ${c.status} ${c.url}`),
      },
      null,
      2
    ),
    'utf-8'
  );
  console.log('Sales Order route:', page.url());
});
