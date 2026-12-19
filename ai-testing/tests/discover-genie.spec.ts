import { test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

test('inspect Genie ChatStream payload and MaterialOut grid', async ({ page }) => {
  const genieCalls: Array<{
    url: string;
    method: string;
    status: number;
    requestBody?: string;
    responseBody?: string;
  }> = [];

  page.on('response', async (res) => {
    const url = res.url();
    if (!url.toLowerCase().includes('genie')) return;
    const req = res.request();
    let requestBody: string | undefined;
    let responseBody: string | undefined;
    try { requestBody = req.postData()?.slice(0, 2000); } catch {}
    try { responseBody = (await res.text()).slice(0, 4000); } catch {}
    genieCalls.push({ url, method: req.method(), status: res.status(), requestBody, responseBody });
  });

  const erpUrl = process.env.ERP_URL || 'https://erpqa.rednote.in';
  await page.goto(erpUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(1000);

  // Navigate to Material Out after initial dashboard load
  await page.goto(`${erpUrl}/#/InventoryStore/MaterialOut`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(2000);

  // If sidebar is in Finance module, expand Store if present
  const storeMenu = page.locator('.al-sidebar a:has-text("Store"), .al-sidebar span:has-text("Store")').first();
  if (await storeMenu.isVisible({ timeout: 2000 }).catch(() => false)) {
    const moLink = page.locator('.al-sidebar a:has-text("Material Out")').first();
    if (!(await moLink.isVisible().catch(() => false))) {
      await storeMenu.click();
    }
  }

  const moInfo = await page.evaluate(() => {
    const headers = Array.from(document.querySelectorAll('.ui-grid-header-cell-label, th'))
      .map((e) => (e.textContent || '').trim())
      .filter(Boolean);
    const rows = Array.from(document.querySelectorAll('.ui-grid-row, tbody tr'))
      .slice(0, 5)
      .map((r) => (r.textContent || '').replace(/\s+/g, ' ').trim());
    const pager = (document.querySelector('.ui-grid-pager-count, .ui-grid-pager-panel') as HTMLElement)?.innerText || '';
    const ftScreens = window.localStorage.getItem('ft_screens')?.slice(0, 600);
    const tokenPreview = window.localStorage.getItem('ft_token')?.slice(0, 40);
    return { url: window.location.href, headers, rows, pager, ftScreens, tokenPreview };
  });

  // Open Genie, send Material Out data query
  const promptInput = page.getByPlaceholder('Ask Genie anything...');
  if (!(await promptInput.isVisible().catch(() => false))) {
    await page.locator('button.genie-fab').click();
    await promptInput.waitFor({ state: 'visible', timeout: 10_000 });
  }

  await promptInput.fill('Show latest 5 Material Out entries');
  await page.locator('button.genie-send-btn').click();

  // Wait for streaming to finish (.genie-bubble-footer appears when done)
  await page.locator('.genie-msg-row--assistant .genie-bubble-footer').first().waitFor({ state: 'visible', timeout: 35_000 });

  const assistantText = await page.locator('.genie-msg-row--assistant .genie-md-body').first().innerText();
  const assistantHtml = await page.locator('.genie-msg-row--assistant .genie-bubble--assistant').first().innerHTML();

  const outPath = path.resolve(__dirname, '../../reports/genie-chatstream-discovery.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify({ moInfo, genieCalls, assistantText, assistantHtml: assistantHtml.slice(0, 4000) }, null, 2),
    'utf-8'
  );
  console.log('Saved ChatStream discovery:', { url: moInfo.url, genieCallsCount: genieCalls.length });
});
