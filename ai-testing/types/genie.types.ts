export interface GenieSseMetadata {
  event: 'metadata';
  conversation_id: string;
  screen_key?: string;
  operation?: string;
  columns?: Array<{ name: string; dataType: string }>;
  data?: Array<Record<string, unknown>>;
  row_count?: number;
  has_more?: boolean;
  query_id?: string;
  execution_time_ms?: number;
  clarification_required?: boolean;
  clarification?: { options?: unknown[] } | null;
}

export interface GenieSseCompleted {
  event: 'completed';
  request_id?: string;
  conversation_id: string;
  response_type?: string;
  provider?: string;
  model?: string;
  usage?: {
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
    estimated_cost_usd?: number;
  };
  latency_ms?: number;
  finish_reason?: string;
  operation?: string;
  row_count?: number;
  has_more?: boolean;
  clarification_required?: boolean;
}

export interface GenieTurnResult {
  prompt: string;
  answerText: string;
  streamedText: string;
  tableText?: string;
  conversationId?: string;
  screenKey?: string;
  operation?: string;
  structuredRows: Array<Record<string, unknown>>;
  rowCount?: number;
  hasMore?: boolean;
  clarificationRequired: boolean;
  latencyMs: number;
  serverLatencyMs?: number;
  model?: string;
  totalTokens?: number;
  httpStatus: number;
}

export type EvalMode = 'deterministic' | 'semantic' | 'hybrid' | 'security';

export interface OracleFilterSpec {
  vendorName?: string;
  moNumber?: string;
  poNumber?: string;
  moStatus?: string;
  fromDate?: string;
  toDate?: string;
  latestN?: number;
}

export interface GenieTestCase {
  id: string;
  title: string;
  category:
    | 'data_retrieval'
    | 'screen_understanding'
    | 'response_accuracy'
    | 'security'
    | 'contextual'
    | 'negative';
  tags?: string[];
  screenRoute: string;
  screenName: string;
  screenContextKey?: string;
  prompts: string[];
  evalMode: EvalMode;
  oracle?: {
    domain: 'material_out' | 'screen_manifest';
    filter?: OracleFilterSpec;
    checkTotalAmount?: boolean;
    checkRowIds?: boolean;
    checkRowCount?: boolean;
  };
  expectedConcepts?: string[];
  mustContainAny?: string[];
  mustNotContain?: string[];
  maxLatencyMs?: number;
  retrievalContext?: string[];
}

export interface ErpSessionMeta {
  userName: string;
  cId: number;
  uId: number;
  CompanyId: number;
  CompanyName: string;
  UserRole: number;
  ScreenId: number[];
}

