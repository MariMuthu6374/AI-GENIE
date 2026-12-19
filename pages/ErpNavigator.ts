import { Page, expect } from '@playwright/test';
import type { ErpSessionMeta } from '../ai-testing/types/genie.types';

/**
 * Handles reliable two-step navigation inside Rednote ERP AngularJS SPA
 * (avoiding initial IsFromLogin dashboard redirects) and reads session metadata.
 */
export class ErpNavigator {
  constructor(private readonly page: Page) {}

  async navigateToScreen(screenRoute: string): Promise<void> {
    const baseUrl = (process.env.ERP_URL || 'https://erpqa.rednote.in').replace(/\/$/, '');
    const normalizedRoute = screenRoute.startsWith('#') ? screenRoute : `#/${screenRoute.replace(/^\/+/, '')}`;

    // Ensure shell is loaded first so IsFromLogin does not hijack hash navigation
    if (!this.page.url().startsWith(baseUrl)) {
      await this.page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
      await this.page.waitForLoadState('networkidle').catch(() => {});
    }

    await this.page.goto(`${baseUrl}/${normalizedRoute}`, { waitUntil: 'domcontentloaded' });
    await this.page.waitForLoadState('networkidle').catch(() => {});

    // Verify Genie launcher is mounted on the screen
    await expect(this.page.locator('button.genie-fab')).toBeVisible({ timeout: 20_000 });
  }

  async getSessionMeta(): Promise<ErpSessionMeta> {
    return this.page.evaluate(() => {
      const raw = window.localStorage.getItem('ft_token') || window.localStorage.getItem('ft_screens') || '{}';
      return JSON.parse(raw) as ErpSessionMeta;
    });
  }
}

