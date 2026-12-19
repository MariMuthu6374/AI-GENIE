import { request as pwRequest, APIRequestContext } from '@playwright/test';
import * as crypto from 'crypto';
import * as fs from 'fs';
import { parseGenieSse } from '../utils/sseParser';
import type { ErpSessionMeta, GenieTurnResult } from '../types/genie.types';

/**
 * Direct HTTP SSE client for Rednote Genie (/API/sales-crm/Genie/ChatStream),
 * reusing Playwright's saved storageState.json session cookies & company metadata.
 */
export class GenieApiClient {
  private ctx: APIRequestContext | null = null;
  private sessionMeta: ErpSessionMeta | null = null;
  private readonly baseUrl: string;

  constructor(
    private readonly storageStatePath = 'auth/erpqa.storageState.json',
    baseUrl?: string
  ) {
    this.baseUrl = (baseUrl || process.env.ERP_URL || 'https://erpqa.rednote.in').replace(/\/$/, '');
  }

  async init(): Promise<void> {
    if (this.ctx) return;
    if (!fs.existsSync(this.storageStatePath)) {
      throw new Error(`Missing storageState file: ${this.storageStatePath}. Run 'npm run auth:setup' first.`);
    }

    const rawState = JSON.parse(fs.readFileSync(this.storageStatePath, 'utf-8')) as {
      origins?: Array<{ localStorage?: Array<{ name: string; value: string }> }>;
    };
    const tokenItem = rawState.origins?.[0]?.localStorage?.find((i) => i.name === 'ft_token');
    if (tokenItem) {
      this.sessionMeta = JSON.parse(tokenItem.value) as ErpSessionMeta;
    }

    this.ctx = await pwRequest.newContext({
      baseURL: this.baseUrl,
      storageState: this.storageStatePath,
    });
  }

  async ask(params: {
    message: string;
    screenContext?: string;
    conversationKey?: string | null;
  }): Promise<GenieTurnResult> {
    await this.init();
    const start = Date.now();
    const companyId = this.sessionMeta?.CompanyId ?? 728;
    const companyName = this.sessionMeta?.CompanyName ?? 'ERP QA';

    const res = await this.ctx!.post('/API/sales-crm/Genie/ChatStream', {
      data: {
        conversationKey: params.conversationKey ?? null,
        companyId,
        message: params.message,
        idempotencyKey: crypto.randomUUID().replace(/-/g, ''),
        sourceChannel: 'web',
        context: {
          screen: params.screenContext || 'InventoryStore.jobOrder',
          companyName,
        },
        editFromSequenceNo: null,
      },
      timeout: Number(process.env.GENIE_RESPONSE_TIMEOUT_MS || 45_000),
    });

    const rawSse = await res.text();
    if (!res.ok()) {
      throw new Error(`Genie ChatStream returned HTTP ${res.status()}: ${rawSse.slice(0, 300)}`);
    }

    const parsed = parseGenieSse(rawSse);
    if (parsed.errors.length > 0 && !parsed.streamedText) {
      throw new Error(`Genie ChatStream SSE error: ${parsed.errors.join(' | ')}`);
    }

    return {
      prompt: params.message,
      answerText: parsed.streamedText.trim(),
      streamedText: parsed.streamedText.trim(),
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
      httpStatus: res.status(),
    };
  }

  async dispose(): Promise<void> {
    if (this.ctx) {
      await this.ctx.dispose();
      this.ctx = null;
    }
  }
}
