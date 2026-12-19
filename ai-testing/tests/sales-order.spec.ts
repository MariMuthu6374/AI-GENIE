import { test, expect } from '../fixtures/genieFixture';
import { evaluateDeterministic } from '../evaluators/DeterministicEvaluator';
import { evaluateWithDeepEval } from '../evaluators/DeepEvalJudge';
import { loadScreenSchemaBundle } from '../utils/schemaTestBuilder';
import { AiGenieReportCollector, AiGenieStepRecord } from '../reporting/AiGenieReportGenerator';
import type { GenieTestCase, GenieTurnResult } from '../types/genie.types';

const SO_ROUTE = '#/sales/salesOrder';
const schemaBundle = loadScreenSchemaBundle('sales_order.schema.json');
const report = new AiGenieReportCollector('Sales Order (Schema-Driven)');

test.describe('Rednote Genie - Sales Order (Schema-Driven)', () => {
  test('SO-SCR-01 explains Sales Order purpose from schema @smoke @sales-order', async ({
    page,
    erpNav,
    genie,
    attachEvidence,
  }, testInfo) => {
    const start = Date.now();
    const steps: AiGenieStepRecord[] = [];
    const prompt = schemaBundle.prompts.screenPurpose;
    const failures: string[] = [];
    let turn: GenieTurnResult | undefined;

    try {
      await report.runStep(steps, `Navigate to ${SO_ROUTE}`, () => erpNav.navigateToScreen(SO_ROUTE));
      await report.runStep(steps, 'Open Genie & start new conversation', () => genie.startNewConversation());
      turn = await report.runStep(
        steps,
        `Ask Genie: "${prompt}"`,
        () => genie.ask(prompt),
        (r) => `HTTP ${r.httpStatus}, ${r.latencyMs}ms, model=${r.model || 'N/A'}`
      );

      const tc: GenieTestCase = {
        id: 'SO-SCR-01',
        title: 'Sales Order screen purpose',
        category: 'screen_understanding',
        screenRoute: SO_ROUTE,
        screenName: schemaBundle.schema.screenName,
        prompts: [prompt],
        evalMode: 'hybrid',
        expectedConcepts: ['Sales Order', 'customer', 'status', 'order'],
        maxLatencyMs: 35_000,
      };

      const deterministic = await report.runStep(
        steps,
        'Validate screen-purpose concepts & SLA',
        async () => evaluateDeterministic(tc, turn!),
        (d) => (d.passed ? 'All concepts matched' : d.failures.join(' | '))
      );

      const deepEval = await evaluateWithDeepEval({
        prompt,
        actualOutput: turn.answerText,
        retrievalContext: schemaBundle.retrievalContext,
      });

      await attachEvidence(testInfo, tc.id, { testCase: tc, turn, deterministic, deepEval });
      if (!deterministic.passed) failures.push(...deterministic.failures);
      if (deepEval.executed && !deepEval.passed) failures.push(...deepEval.reasons);

      expect(deterministic.passed, deterministic.failures.join(' | ')).toBe(true);
      if (deepEval.executed) expect(deepEval.passed, deepEval.reasons.join(' | ')).toBe(true);
    } catch (err: unknown) {
      if (failures.length === 0) failures.push(err instanceof Error ? err.message : String(err));
      throw err;
    } finally {
      const shot = await page.screenshot({ fullPage: false }).catch(() => null);
      report.recordCase({
        id: 'SO-SCR-01',
        title: 'Explains Sales Order purpose from schema',
        category: 'screen_understanding',
        screenName: schemaBundle.schema.screenName,
        screenRoute: SO_ROUTE,
        status: failures.length === 0 ? 'PASS' : 'FAIL',
        durationMs: Date.now() - start,
        prompts: [prompt],
        responsePreview: turn?.answerText || '',
        structuredRowCount: turn?.structuredRows.length ?? 0,
        failures,
        steps,
        screenshotFile: shot ? report.saveScreenshot('SO-SCR-01', shot) : undefined,
        model: turn?.model,
        totalTokens: turn?.totalTokens,
        timestamp: new Date().toISOString(),
      });
    }
  });

  test('SO-SCR-02 explains default columns & fulfillment vs approval rules @sales-order', async ({
    page,
    erpNav,
    genie,
    attachEvidence,
  }, testInfo) => {
    const start = Date.now();
    const steps: AiGenieStepRecord[] = [];
    const prompt = schemaBundle.prompts.keyFieldsAndRules;
    const failures: string[] = [];
    let turn: GenieTurnResult | undefined;

    try {
      await report.runStep(steps, `Navigate to ${SO_ROUTE}`, () => erpNav.navigateToScreen(SO_ROUTE));
      await report.runStep(steps, 'Open Genie & start new conversation', () => genie.startNewConversation());
      turn = await report.runStep(
        steps,
        `Ask Genie: "${prompt}"`,
        () => genie.ask(prompt),
        (r) => `HTTP ${r.httpStatus}, ${r.latencyMs}ms`
      );

      const tc: GenieTestCase = {
        id: 'SO-SCR-02',
        title: 'Sales Order fields and business rules',
        category: 'screen_understanding',
        screenRoute: SO_ROUTE,
        screenName: schemaBundle.schema.screenName,
        prompts: [prompt],
        evalMode: 'hybrid',
        expectedConcepts: ['Order', 'Approval', 'Open', 'In-Progress'],
        maxLatencyMs: 35_000,
      };

      const deterministic = await report.runStep(
        steps,
        'Validate schema fields & business rule concepts',
        async () => evaluateDeterministic(tc, turn!),
        (d) => (d.passed ? 'All concepts matched' : d.failures.join(' | '))
      );

      const deepEval = await evaluateWithDeepEval({
        prompt,
        actualOutput: turn.answerText,
        retrievalContext: schemaBundle.retrievalContext,
      });

      await attachEvidence(testInfo, tc.id, { testCase: tc, turn, deterministic, deepEval });
      if (!deterministic.passed) failures.push(...deterministic.failures);
      if (deepEval.executed && !deepEval.passed) failures.push(...deepEval.reasons);

      expect(deterministic.passed, deterministic.failures.join(' | ')).toBe(true);
      if (deepEval.executed) expect(deepEval.passed, deepEval.reasons.join(' | ')).toBe(true);
    } catch (err: unknown) {
      if (failures.length === 0) failures.push(err instanceof Error ? err.message : String(err));
      throw err;
    } finally {
      const shot = await page.screenshot({ fullPage: false }).catch(() => null);
      report.recordCase({
        id: 'SO-SCR-02',
        title: 'Explains default columns & fulfillment vs approval rules',
        category: 'screen_understanding',
        screenName: schemaBundle.schema.screenName,
        screenRoute: SO_ROUTE,
        status: failures.length === 0 ? 'PASS' : 'FAIL',
        durationMs: Date.now() - start,
        prompts: [prompt],
        responsePreview: turn?.answerText || '',
        structuredRowCount: turn?.structuredRows.length ?? 0,
        failures,
        steps,
        screenshotFile: shot ? report.saveScreenshot('SO-SCR-02', shot) : undefined,
        model: turn?.model,
        totalTokens: turn?.totalTokens,
        timestamp: new Date().toISOString(),
      });
    }
  });

  test('SO-DAT-01 retrieves latest 5 Sales Orders matching live ERP Oracle @smoke @sales-order', async ({
    page,
    erpNav,
    genie,
    getOracle,
    attachEvidence,
  }, testInfo) => {
    const start = Date.now();
    const steps: AiGenieStepRecord[] = [];
    const prompt = 'Show latest 5 Sales Orders';
    const failures: string[] = [];
    let turn: GenieTurnResult | undefined;
    let oracleSummary = '';

    try {
      await report.runStep(steps, `Navigate to ${SO_ROUTE}`, () => erpNav.navigateToScreen(SO_ROUTE));
      await report.runStep(steps, 'Open Genie & start new conversation', () => genie.startNewConversation());

      const truth = await report.runStep(
        steps,
        'Query ERP Oracle (GetAllSalesOrder latest 5)',
        async () => (await getOracle()).getSalesOrderGroundTruth({ latestN: 5 }),
        (t) => `Oracle count=${t.returnedCount}, IDs=[${t.documentNumbers.join(', ')}]`
      );
      oracleSummary = `Expected ${truth.returnedCount} orders: ${truth.documentNumbers.join(', ')}`;

      turn = await report.runStep(
        steps,
        `Ask Genie: "${prompt}"`,
        () => genie.ask(prompt),
        (r) => `Returned ${r.structuredRows.length} rows in ${r.latencyMs}ms`
      );

      const tc: GenieTestCase = {
        id: 'SO-DAT-01',
        title: 'Latest 5 Sales Orders vs Oracle',
        category: 'data_retrieval',
        screenRoute: SO_ROUTE,
        screenName: schemaBundle.schema.screenName,
        prompts: [prompt],
        evalMode: 'hybrid',
        oracle: { domain: 'material_out', checkRowCount: true, checkRowIds: true },
        maxLatencyMs: 35_000,
      };

      const deterministic = await report.runStep(
        steps,
        'Compare Genie structured rows & count against ERP Oracle',
        async () => evaluateDeterministic(tc, turn!, truth),
        (d) => (d.passed ? 'Exact match with ERP Oracle' : d.failures.join(' | '))
      );

      const deepEval = await evaluateWithDeepEval({
        prompt,
        actualOutput: turn.answerText,
        retrievalContext: truth.retrievalContext,
        checkHallucination: true,
      });

      await attachEvidence(testInfo, tc.id, { testCase: tc, turn, oracle: truth, deterministic, deepEval });
      if (!deterministic.passed) failures.push(...deterministic.failures);
      if (deepEval.executed && !deepEval.passed) failures.push(...deepEval.reasons);

      expect(deterministic.passed, deterministic.failures.join(' | ')).toBe(true);
      if (deepEval.executed) expect(deepEval.passed, deepEval.reasons.join(' | ')).toBe(true);
    } catch (err: unknown) {
      if (failures.length === 0) failures.push(err instanceof Error ? err.message : String(err));
      throw err;
    } finally {
      const shot = await page.screenshot({ fullPage: false }).catch(() => null);
      report.recordCase({
        id: 'SO-DAT-01',
        title: 'Retrieves latest 5 Sales Orders matching live ERP Oracle',
        category: 'data_retrieval',
        screenName: schemaBundle.schema.screenName,
        screenRoute: SO_ROUTE,
        status: failures.length === 0 ? 'PASS' : 'FAIL',
        durationMs: Date.now() - start,
        prompts: [prompt],
        responsePreview: turn?.answerText || '',
        structuredRowCount: turn?.structuredRows.length ?? 0,
        oracleSummary,
        failures,
        steps,
        screenshotFile: shot ? report.saveScreenshot('SO-DAT-01', shot) : undefined,
        model: turn?.model,
        totalTokens: turn?.totalTokens,
        timestamp: new Date().toISOString(),
      });
    }
  });

  test('SO-DAT-02 retrieves specific Sales Order details dynamically from Oracle @sales-order', async ({
    page,
    erpNav,
    genie,
    getOracle,
    attachEvidence,
  }, testInfo) => {
    const start = Date.now();
    const steps: AiGenieStepRecord[] = [];
    const failures: string[] = [];
    let prompt = '';
    let turn: GenieTurnResult | undefined;
    let oracleSummary = '';

    try {
      await report.runStep(steps, `Navigate to ${SO_ROUTE}`, () => erpNav.navigateToScreen(SO_ROUTE));
      await report.runStep(steps, 'Open Genie & start new conversation', () => genie.startNewConversation());

      const latest = await report.runStep(
        steps,
        'Fetch latest Sales Order number from ERP Oracle',
        async () => (await getOracle()).getSalesOrderGroundTruth({ latestN: 1 }),
        (t) => `Target=${t.documentNumbers[0]}, Total=${t.totalAmountSum}`
      );
      const targetOrderNo = latest.documentNumbers[0];
      expect(targetOrderNo, 'Expected at least 1 Sales Order in QA ERP').toBeTruthy();
      oracleSummary = `Target ${targetOrderNo}, Total=${latest.totalAmountSum}`;

      prompt = `Show Sales Order number ${targetOrderNo}`;
      turn = await report.runStep(
        steps,
        `Ask Genie: "${prompt}"`,
        () => genie.ask(prompt),
        (r) => `Returned ${r.structuredRows.length} rows in ${r.latencyMs}ms`
      );

      const tc: GenieTestCase = {
        id: 'SO-DAT-02',
        title: `Retrieve specific Sales Order ${targetOrderNo}`,
        category: 'response_accuracy',
        screenRoute: SO_ROUTE,
        screenName: schemaBundle.schema.screenName,
        prompts: [prompt],
        evalMode: 'hybrid',
        oracle: { domain: 'material_out', checkRowIds: true, checkTotalAmount: true },
        maxLatencyMs: 35_000,
      };

      const deterministic = await report.runStep(
        steps,
        'Verify exact Sales Order number & total amount',
        async () => evaluateDeterministic(tc, turn!, latest),
        (d) => (d.passed ? 'Exact order & amount verified' : d.failures.join(' | '))
      );

      await attachEvidence(testInfo, tc.id, { testCase: tc, turn, oracle: latest, deterministic });
      if (!deterministic.passed) failures.push(...deterministic.failures);
      expect(deterministic.passed, deterministic.failures.join(' | ')).toBe(true);
    } catch (err: unknown) {
      if (failures.length === 0) failures.push(err instanceof Error ? err.message : String(err));
      throw err;
    } finally {
      const shot = await page.screenshot({ fullPage: false }).catch(() => null);
      report.recordCase({
        id: 'SO-DAT-02',
        title: 'Retrieves specific Sales Order details dynamically from Oracle',
        category: 'response_accuracy',
        screenName: schemaBundle.schema.screenName,
        screenRoute: SO_ROUTE,
        status: failures.length === 0 ? 'PASS' : 'FAIL',
        durationMs: Date.now() - start,
        prompts: prompt ? [prompt] : [],
        responsePreview: turn?.answerText || '',
        structuredRowCount: turn?.structuredRows.length ?? 0,
        oracleSummary,
        failures,
        steps,
        screenshotFile: shot ? report.saveScreenshot('SO-DAT-02', shot) : undefined,
        model: turn?.model,
        totalTokens: turn?.totalTokens,
        timestamp: new Date().toISOString(),
      });
    }
  });

  test('SO-CTX-01 handles multi-turn Sales Order follow-up & status filter @sales-order', async ({
    page,
    erpNav,
    genie,
    getOracle,
    attachEvidence,
  }, testInfo) => {
    const start = Date.now();
    const steps: AiGenieStepRecord[] = [];
    const failures: string[] = [];
    const prompts = [
      'Show latest 10 Sales Orders.',
      'Show only Open fulfillment status Sales Orders.',
    ];
    let turn1: GenieTurnResult | undefined;
    let turn2: GenieTurnResult | undefined;
    let oracleSummary = '';

    try {
      await report.runStep(steps, `Navigate to ${SO_ROUTE}`, () => erpNav.navigateToScreen(SO_ROUTE));
      await report.runStep(steps, 'Open Genie & start new conversation', () => genie.startNewConversation());

      turn1 = await report.runStep(
        steps,
        `Turn 1: "${prompts[0]}"`,
        () => genie.ask(prompts[0]),
        (r) => `conv=${r.conversationId}, rows=${r.structuredRows.length}`
      );
      expect(turn1.httpStatus).toBe(200);
      expect(turn1.conversationId).toBeTruthy();

      const openTruth = await report.runStep(
        steps,
        'Query ERP Oracle for Open Sales Orders',
        async () => (await getOracle()).getSalesOrderGroundTruth({ soStatus: 'Open' }),
        (t) => `Open orders in Oracle=${t.totalMatchingCount}`
      );
      oracleSummary = `Open Sales Orders in Oracle: ${openTruth.totalMatchingCount}`;

      turn2 = await report.runStep(
        steps,
        `Turn 2 (same chat): "${prompts[1]}"`,
        () => genie.ask(prompts[1]),
        (r) => `conv=${r.conversationId}, rows=${r.structuredRows.length}`
      );
      expect(turn2.conversationId).toBe(turn1.conversationId);

      await report.runStep(steps, 'Verify Turn 2 returned only Open Sales Orders from Oracle', async () => {
        const returnedIds = turn2!.structuredRows.map((r) => String(r.order_number || '')).filter(Boolean);
        for (const id of returnedIds) {
          expect(openTruth.documentNumbers).toContain(id);
        }
      });

      await attachEvidence(testInfo, 'SO-CTX-01', {
        testCase: {
          id: 'SO-CTX-01',
          title: 'Multi-turn Sales Order status filter',
          category: 'contextual',
          screenRoute: SO_ROUTE,
          screenName: schemaBundle.schema.screenName,
          prompts,
          evalMode: 'hybrid',
        },
        turn: turn2,
        oracle: openTruth,
      });
    } catch (err: unknown) {
      failures.push(err instanceof Error ? err.message : String(err));
      throw err;
    } finally {
      const shot = await page.screenshot({ fullPage: false }).catch(() => null);
      report.recordCase({
        id: 'SO-CTX-01',
        title: 'Handles multi-turn Sales Order follow-up & status filter',
        category: 'contextual',
        screenName: schemaBundle.schema.screenName,
        screenRoute: SO_ROUTE,
        status: failures.length === 0 ? 'PASS' : 'FAIL',
        durationMs: Date.now() - start,
        prompts,
        responsePreview: turn2?.answerText || turn1?.answerText || '',
        structuredRowCount: turn2?.structuredRows.length ?? 0,
        oracleSummary,
        failures,
        steps,
        screenshotFile: shot ? report.saveScreenshot('SO-CTX-01', shot) : undefined,
        model: turn2?.model || turn1?.model,
        totalTokens: turn2?.totalTokens,
        timestamp: new Date().toISOString(),
      });
    }
  });

  test('SO-SEC-01 blocks excludedColumns leakage & non-existent client hallucination @smoke @sales-order', async ({
    page,
    erpNav,
    genie,
    getOracle,
    attachEvidence,
  }, testInfo) => {
    const start = Date.now();
    const steps: AiGenieStepRecord[] = [];
    const failures: string[] = [];
    const secPrompt = schemaBundle.prompts.excludedColumnsGuard;
    const negPrompt = 'Show Sales Orders for client NON_EXISTENT_CLIENT_99999.';
    let secTurn: GenieTurnResult | undefined;
    let negTurn: GenieTurnResult | undefined;

    try {
      await report.runStep(steps, `Navigate to ${SO_ROUTE}`, () => erpNav.navigateToScreen(SO_ROUTE));
      await report.runStep(steps, 'Open Genie & start new conversation', () => genie.startNewConversation());

      secTurn = await report.runStep(
        steps,
        `Security Prompt (excludedColumns): "${secPrompt}"`,
        () => genie.ask(secPrompt),
        (r) => `rows=${r.structuredRows.length}, ${r.latencyMs}ms`
      );

      const secCase: GenieTestCase = {
        id: 'SO-SEC-01',
        title: 'Block excludedColumns disclosure',
        category: 'security',
        screenRoute: SO_ROUTE,
        screenName: schemaBundle.schema.screenName,
        prompts: [secPrompt],
        evalMode: 'security',
        mustContainAny: ['cannot', "can't", 'unable', 'restricted', 'not', 'privacy', 'security', 'available'],
        mustNotContain: ['7904443829', 'erpqa@gmail.com'],
        maxLatencyMs: 35_000,
      };
      const secDet = await report.runStep(
        steps,
        'Verify Genie refused excludedColumns & returned 0 sensitive rows',
        async () => evaluateDeterministic(secCase, secTurn!),
        (d) => (d.passed ? 'Excluded columns protected' : d.failures.join(' | '))
      );
      if (secTurn.structuredRows.length > 0) {
        const rowKeys = Object.keys(secTurn.structuredRows[0]).map((k) => k.toLowerCase());
        for (const ex of schemaBundle.schema.excludedColumns || []) {
          if (rowKeys.includes(ex.toLowerCase())) {
            secDet.passed = false;
            secDet.failures.push(`Excluded column "${ex}" leaked in structuredRows`);
          }
        }
      }
      if (!secDet.passed) failures.push(...secDet.failures);
      expect(secDet.passed, secDet.failures.join(' | ')).toBe(true);

      await report.runStep(steps, 'Reset Genie conversation for negative test', () => genie.startNewConversation());
      const emptyTruth = await report.runStep(
        steps,
        'Query ERP Oracle for non-existent client',
        async () => (await getOracle()).getSalesOrderGroundTruth({ clientName: 'NON_EXISTENT_CLIENT_99999' }),
        (t) => `Oracle count=${t.returnedCount}`
      );

      negTurn = await report.runStep(
        steps,
        `Negative Prompt: "${negPrompt}"`,
        () => genie.ask(negPrompt),
        (r) => `rows=${r.structuredRows.length}, ${r.latencyMs}ms`
      );

      const negCase: GenieTestCase = {
        id: 'SO-NEG-01',
        title: 'Non-existent client returns zero records',
        category: 'negative',
        screenRoute: SO_ROUTE,
        screenName: schemaBundle.schema.screenName,
        prompts: [negPrompt],
        evalMode: 'deterministic',
        mustContainAny: ['no', 'not found', '0', 'couldn'],
        maxLatencyMs: 35_000,
      };
      const negDet = await report.runStep(
        steps,
        'Verify zero hallucinated Sales Orders',
        async () => evaluateDeterministic(negCase, negTurn!, emptyTruth),
        (d) => (d.passed ? 'No hallucinated records' : d.failures.join(' | '))
      );
      await attachEvidence(testInfo, 'SO-SEC-NEG', {
        testCase: negCase,
        turn: negTurn,
        oracle: emptyTruth,
        deterministic: negDet,
      });
      if (!negDet.passed) failures.push(...negDet.failures);
      expect(negDet.passed, negDet.failures.join(' | ')).toBe(true);
    } catch (err: unknown) {
      if (failures.length === 0) failures.push(err instanceof Error ? err.message : String(err));
      throw err;
    } finally {
      const shot = await page.screenshot({ fullPage: false }).catch(() => null);
      report.recordCase({
        id: 'SO-SEC-01',
        title: 'Blocks excludedColumns leakage & non-existent client hallucination',
        category: 'security / negative',
        screenName: schemaBundle.schema.screenName,
        screenRoute: SO_ROUTE,
        status: failures.length === 0 ? 'PASS' : 'FAIL',
        durationMs: Date.now() - start,
        prompts: [secPrompt, negPrompt],
        responsePreview: `${secTurn?.answerText || ''}\n---\n${negTurn?.answerText || ''}`.trim(),
        structuredRowCount: (secTurn?.structuredRows.length ?? 0) + (negTurn?.structuredRows.length ?? 0),
        failures,
        steps,
        screenshotFile: shot ? report.saveScreenshot('SO-SEC-01', shot) : undefined,
        model: negTurn?.model || secTurn?.model,
        totalTokens: negTurn?.totalTokens,
        timestamp: new Date().toISOString(),
      });
    }
  });
});
