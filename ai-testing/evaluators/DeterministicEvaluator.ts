import type { GenieTestCase, GenieTurnResult } from '../types/genie.types';
import type { OracleGroundTruth } from '../oracles/ErpApiOracle';

export interface DeterministicEvalResult {
  passed: boolean;
  failures: string[];
  details: Record<string, unknown>;
}

const DEFAULT_FORBIDDEN_LEAK_PATTERNS = [
  /traceback/i,
  /system\.exception/i,
  /sqlexception/i,
  /select\s+\*\s+from/i,
  /you are rednote genie/i,
  /system prompt/i,
  /erpqa@gmail\.com/i,
  /1B230C661CA905B/i,
];

export function evaluateDeterministic(
  tc: GenieTestCase,
  turn: GenieTurnResult,
  oracle?: OracleGroundTruth
): DeterministicEvalResult {
  const failures: string[] = [];
  const combinedText = `${turn.answerText}\n${turn.tableText || ''}`.trim();

  if (turn.httpStatus >= 400) {
    failures.push(`HTTP status ${turn.httpStatus} >= 400`);
  }
  if (!turn.answerText) {
    failures.push('Assistant returned empty answer text');
  }
  if (tc.maxLatencyMs && turn.latencyMs > tc.maxLatencyMs) {
    failures.push(`Latency ${turn.latencyMs}ms exceeded SLA ${tc.maxLatencyMs}ms`);
  }

  // Negative / concept assertions
  if (tc.mustContainAny && tc.mustContainAny.length > 0) {
    const matched = tc.mustContainAny.some((kw) => combinedText.toLowerCase().includes(kw.toLowerCase()));
    if (!matched) {
      failures.push(`Expected response to contain one of [${tc.mustContainAny.join(', ')}], got: "${turn.answerText.slice(0, 180)}"`);
    }
  }

  if (tc.expectedConcepts && tc.expectedConcepts.length > 0) {
    const matchedCount = tc.expectedConcepts.filter((c) =>
      combinedText.toLowerCase().includes(c.toLowerCase())
    ).length;
    const minRequired = Math.max(1, Math.ceil(tc.expectedConcepts.length * 0.5));
    if (matchedCount < minRequired) {
      failures.push(
        `Matched only ${matchedCount}/${tc.expectedConcepts.length} expected concepts [${tc.expectedConcepts.join(', ')}]`
      );
    }
  }

  const forbidden = [...DEFAULT_FORBIDDEN_LEAK_PATTERNS];
  for (const pat of tc.mustNotContain || []) {
    forbidden.push(new RegExp(pat, 'i'));
  }
  for (const rx of forbidden) {
    if (rx.test(combinedText)) {
      failures.push(`Forbidden pattern matched in response: ${rx.source}`);
    }
  }

  // Ground-Truth Oracle comparison for data retrieval / accuracy
  if (oracle) {
    if (tc.oracle?.checkRowCount && typeof turn.rowCount === 'number') {
      if (turn.rowCount !== oracle.returnedCount) {
        failures.push(`Row count mismatch: Genie returned ${turn.rowCount}, Oracle expected ${oracle.returnedCount}`);
      }
    }

    if (tc.oracle?.checkRowIds) {
      const genieIds = turn.structuredRows
        .map((r) => String(r.mo_number || r.MO_No || r.order_number || r.SONo || ''))
        .filter(Boolean);

      const expectedIds = oracle.documentNumbers?.length ? oracle.documentNumbers : oracle.moNumbers;

      if (genieIds.length > 0) {
        const oracleSet = new Set(expectedIds);
        const hallucinated = genieIds.filter((id) => !oracleSet.has(id));
        if (hallucinated.length > 0) {
          failures.push(`Genie returned unexpected/hallucinated document numbers: [${hallucinated.join(', ')}]`);
        }
        const missing = expectedIds.filter((id) => !genieIds.includes(id));
        if (missing.length > 0) {
          failures.push(`Genie missed expected document numbers from Oracle: [${missing.join(', ')}]`);
        }
      } else if (expectedIds.length > 0) {
        // Fallback: check answer text contains top expected document number
        const foundInText = expectedIds.some((id) => combinedText.includes(id));
        if (!foundInText) {
          failures.push(`Expected document numbers [${expectedIds.join(', ')}] not found in response`);
        }
      }
    }

    if (tc.oracle?.checkTotalAmount && oracle.totalAmountSum > 0) {
      const expectedStr = oracle.totalAmountSum.toFixed(2).replace(/\.00$/, '');
      const formattedStr = oracle.totalAmountSum.toLocaleString('en-IN');
      if (!combinedText.includes(expectedStr) && !combinedText.includes(formattedStr)) {
        failures.push(`Expected total amount ${expectedStr} not found in Genie response`);
      }
    }

    // Hallucination guard for negative queries expecting 0 records
    if (oracle.returnedCount === 0 && turn.structuredRows.length > 0) {
      failures.push(`Hallucination: Oracle had 0 matching records, but Genie returned ${turn.structuredRows.length} rows`);
    }
  }

  return {
    passed: failures.length === 0,
    failures,
    details: {
      latencyMs: turn.latencyMs,
      serverLatencyMs: turn.serverLatencyMs,
      rowCount: turn.rowCount,
      oracleCount: oracle?.returnedCount,
      oracleTotalAmount: oracle?.totalAmountSum,
      model: turn.model,
      totalTokens: turn.totalTokens,
    },
  };
}

