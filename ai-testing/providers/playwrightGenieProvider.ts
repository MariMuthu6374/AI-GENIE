import { chromium, Browser, Page } from 'playwright';
import type { ApiProvider, CallApiContextParams, ProviderResponse } from 'promptfoo';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { GenieApiClient } from '../oracles/GenieApiClient';
import { ErpNavigator } from '../../pages/ErpNavigator';
import { GenieWidgetPage } from '../../pages/GenieWidgetPage';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

interface ProviderConfig {
  mode?: 'api' | 'ui';
  screenContext?: string;
  screenRoute?: string;
  storageStatePath?: string;
}

/**
 * Promptfoo Custom TypeScript Provider for Rednote Genie.
 * - mode: 'api' (default) replays /API/sales-crm/Genie/ChatStream using Playwright's auth storageState (fast scale).
 * - mode: 'ui' drives the live browser Genie drawer via GenieWidgetPage POM.
 */
export default class PlaywrightGenieProvider implements ApiProvider {
  private readonly cfg: ProviderConfig;
  private readonly providerId: string;
  private apiClient: GenieApiClient | null = null;
  private browser: Browser | null = null;
  private page: Page | null = null;

  constructor(options: { id?: string; config?: ProviderConfig }) {
    this.providerId = options.id || 'rednote-genie-playwright';
    this.cfg = options.config || {};
  }

  id(): string {
    return this.providerId;
  }

  async callApi(prompt: string, context?: CallApiContextParams): Promise<ProviderResponse> {
    const mode = this.cfg.mode || 'api';
    const vars = (context?.vars || {}) as Record<string, string>;
    const screenContext = vars.screenContext || this.cfg.screenContext || 'InventoryStore.jobOrder';
    const screenRoute = vars.screenRoute || this.cfg.screenRoute || '#/InventoryStore/MaterialOut';
    const storagePath = this.cfg.storageStatePath || 'auth/erpqa.storageState.json';

    try {
      if (mode === 'ui') {
        if (!this.browser) {
          this.browser = await chromium.launch({ headless: true });
          const browserCtx = await this.browser.newContext({ storageState: storagePath });
          this.page = await browserCtx.newPage();
        }
        const nav = new ErpNavigator(this.page!);
        await nav.navigateToScreen(screenRoute);
        const genie = new GenieWidgetPage(this.page!);
        await genie.startNewConversation();
        const res = await genie.ask(prompt);
        return {
          output: res.answerText,
          metadata: {
            mode: 'ui',
            latencyMs: res.latencyMs,
            rowCount: res.rowCount,
            structuredRows: res.structuredRows,
            model: res.model,
          },
          tokenUsage: res.totalTokens ? { total: res.totalTokens } : undefined,
        };
      }

      if (!this.apiClient) {
        this.apiClient = new GenieApiClient(storagePath);
      }
      const res = await this.apiClient.ask({ message: prompt, screenContext });
      const outputWithRows =
        res.structuredRows.length > 0
          ? `${res.answerText}\n\n[Structured Results]\n${JSON.stringify(res.structuredRows)}`
          : res.answerText;
      return {
        output: outputWithRows,
        metadata: {
          mode: 'api',
          latencyMs: res.latencyMs,
          serverLatencyMs: res.serverLatencyMs,
          rowCount: res.rowCount,
          structuredRows: res.structuredRows,
          model: res.model,
        },
        tokenUsage: res.totalTokens ? { total: res.totalTokens } : undefined,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { error: `Rednote Genie provider error: ${msg}` };
    }
  }
}
