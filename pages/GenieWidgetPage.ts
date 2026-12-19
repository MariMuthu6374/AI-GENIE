import { Page, Locator, expect } from '@playwright/test';
import { parseGenieSse } from '../ai-testing/utils/sseParser';
import type { GenieTurnResult } from '../ai-testing/types/genie.types';

/**
 * Page Object for the Rednote Genie AI Assistant drawer inside Rednote ERP.
 * Selectors verified against https://erpqa.rednote.in/.
 */
export class GenieWidgetPage {
  readonly launcherBtn: Locator;
  readonly panel: Locator;
  readonly newChatBtn: Locator;
  readonly closeBtn: Locator;
  readonly expandBtn: Locator;
  readonly starterBtns: Locator;
  readonly promptInput: Locator;
  readonly sendBtn: Locator;
  readonly assistantRows: Locator;

  constructor(private readonly page: Page) {
    this.launcherBtn = page.locator('button.genie-fab');
    this.panel = page.locator('section.genie-panel[aria-label="Rednote Genie AI Assistant"]');
    this.newChatBtn = this.panel.locator('button[aria-label="Start new conversation"]');
    this.closeBtn = this.panel.locator('button[aria-label="Close Genie chat"]');
    this.expandBtn = this.panel.locator('button.genie-expand-btn');
    this.starterBtns = this.panel.locator('button.genie-starter-btn');
    this.promptInput = this.panel.getByPlaceholder('Ask Genie anything...');
    this.sendBtn = this.panel.locator('button.genie-send-btn');
    this.assistantRows = this.panel.locator('.genie-msg-row--assistant');
  }

  async openIfClosed(): Promise<void> {
    if (!(await this.panel.isVisible().catch(() => false))) {
      await expect(this.launcherBtn).toBeVisible({ timeout: 15_000 });
      await this.launcherBtn.click();
      await expect(this.promptInput).toBeVisible({ timeout: 10_000 });
    }
  }

  async startNewConversation(): Promise<void> {
    await this.openIfClosed();
    await this.newChatBtn.click();
    await expect(this.promptInput).toBeEnabled({ timeout: 10_000 });
  }

  async getStarterPrompts(): Promise<string[]> {
    await this.openIfClosed();
    const count = await this.starterBtns.count();
    const prompts: string[] = [];
    for (let i = 0; i < count; i++) {
      prompts.push((await this.starterBtns.nth(i).locator('.genie-starter-text').innerText()).trim());
    }
    return prompts;
  }

  async ask(prompt: string, timeoutMs = Number(process.env.GENIE_RESPONSE_TIMEOUT_MS || 45_000)): Promise<GenieTurnResult> {
    await this.openIfClosed();
    const prevAssistantCount = await this.assistantRows.count();
    const start = Date.now();

    await this.promptInput.fill(prompt);
    await expect(this.sendBtn).toBeEnabled({ timeout: 5_000 });

    const [chatResponse] = await Promise.all([
      this.page.waitForResponse(
        (res) => res.url().includes('/Genie/ChatStream') && res.request().method() === 'POST',
        { timeout: timeoutMs }
      ),
      this.sendBtn.click(),
    ]);

    const httpStatus = chatResponse.status();
    const rawSse = await chatResponse.text().catch(() => '');
    if (httpStatus >= 400) {
      throw new Error(`Genie ChatStream returned HTTP ${httpStatus}: ${rawSse.slice(0, 300)}`);
    }
    const parsed = parseGenieSse(rawSse);

    const latestAssistant = this.assistantRows.nth(prevAssistantCount);
    await expect(latestAssistant).toBeVisible({ timeout: timeoutMs });

    // Wait until streaming stops (footer or clarification bubble renders)
    await expect(
      latestAssistant.locator('.genie-bubble-footer, .genie-bubble--clarification').first()
    ).toBeVisible({ timeout: timeoutMs });

    const mdBody = latestAssistant.locator('.genie-md-body').first();
    const answerText = (await mdBody.isVisible().catch(() => false))
      ? (await mdBody.innerText()).trim()
      : parsed.streamedText.trim();

    const resultBlock = latestAssistant.locator('.genie-result-block').first();
    const tableText = (await resultBlock.isVisible().catch(() => false))
      ? (await resultBlock.innerText()).trim()
      : undefined;

    return {
      prompt,
      answerText,
      streamedText: parsed.streamedText.trim(),
      tableText,
      conversationId: parsed.conversationId,
      screenKey: parsed.metadata?.screen_key,
      operation: parsed.metadata?.operation || parsed.completed?.operation,
      structuredRows: parsed.metadata?.data || [],
      rowCount: parsed.metadata?.row_count ?? parsed.completed?.row_count,
      hasMore: parsed.metadata?.has_more ?? parsed.completed?.has_more,
      clarificationRequired: Boolean(
        parsed.metadata?.clarification_required ?? parsed.completed?.clarification_required
      ),
      latencyMs: Date.now() - start,
      serverLatencyMs: parsed.completed?.latency_ms,
      model: parsed.completed?.model,
      totalTokens: parsed.completed?.usage?.total_tokens,
      httpStatus,
    };
  }
}

