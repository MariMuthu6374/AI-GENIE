import { test, expect } from '../fixtures/genieFixture';
import { evaluateDeterministic } from '../evaluators/DeterministicEvaluator';
import { evaluateWithDeepEval } from '../evaluators/DeepEvalJudge';
import { loadScreenSchemaBundle } from '../utils/schemaTestBuilder';
import type { GenieTestCase } from '../types/genie.types';

const SO_ROUTE = '#/sales/salesOrder';
const schemaBundle = loadScreenSchemaBundle('sales_order.schema.json');

test.describe('Rednote Genie - Sales Order (Schema-Driven)', () => {
  test('SO-SCR-01 explains Sales Order purpose from schema @smoke @sales-order', async ({
    erpNav,
    genie,
    attachEvidence,
  }, testInfo) => {
    await erpNav.navigateToScreen(SO_ROUTE);
    await genie.startNewConversation();

    const prompt = schemaBundle.prompts.screenPurpose;
    const turn = await genie.ask(prompt);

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

    const deterministic = evaluateDeterministic(tc, turn);
    const deepEval = await evaluateWithDeepEval({
      prompt,
      actualOutput: turn.answerText,
      retrievalContext: schemaBundle.retrievalContext,
    });

    await attachEvidence(testInfo, tc.id, { testCase: tc, turn, deterministic, deepEval });
    expect(deterministic.passed, deterministic.failures.join(' | ')).toBe(true);
    if (deepEval.executed) expect(deepEval.passed, deepEval.reasons.join(' | ')).toBe(true);
  });

  test('SO-SCR-02 explains default columns & fulfillment vs approval rules @sales-order', async ({
    erpNav,
    genie,
    attachEvidence,
  }, testInfo) => {
    await erpNav.navigateToScreen(SO_ROUTE);
    await genie.startNewConversation();

    const prompt = schemaBundle.prompts.keyFieldsAndRules;
    const turn = await genie.ask(prompt);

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

    const deterministic = evaluateDeterministic(tc, turn);
    const deepEval = await evaluateWithDeepEval({
      prompt,
      actualOutput: turn.answerText,
      retrievalContext: schemaBundle.retrievalContext,
    });

    await attachEvidence(testInfo, tc.id, { testCase: tc, turn, deterministic, deepEval });
    expect(deterministic.passed, deterministic.failures.join(' | ')).toBe(true);
    if (deepEval.executed) expect(deepEval.passed, deepEval.reasons.join(' | ')).toBe(true);
  });

  test('SO-DAT-01 retrieves latest 5 Sales Orders matching live ERP Oracle @smoke @sales-order', async ({
    erpNav,
    genie,
    getOracle,
    attachEvidence,
  }, testInfo) => {
    await erpNav.navigateToScreen(SO_ROUTE);
    await genie.startNewConversation();

    const oracle = await getOracle();
    const truth = await oracle.getSalesOrderGroundTruth({ latestN: 5 });

    const prompt = 'Show latest 5 Sales Orders';
    const turn = await genie.ask(prompt);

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

    const deterministic = evaluateDeterministic(tc, turn, truth);
    const deepEval = await evaluateWithDeepEval({
      prompt,
      actualOutput: turn.answerText,
      retrievalContext: truth.retrievalContext,
      checkHallucination: true,
    });

    await attachEvidence(testInfo, tc.id, { testCase: tc, turn, oracle: truth, deterministic, deepEval });
    expect(deterministic.passed, deterministic.failures.join(' | ')).toBe(true);
    if (deepEval.executed) expect(deepEval.passed, deepEval.reasons.join(' | ')).toBe(true);
  });

  test('SO-DAT-02 retrieves specific Sales Order details dynamically from Oracle @sales-order', async ({
    erpNav,
    genie,
    getOracle,
    attachEvidence,
  }, testInfo) => {
    await erpNav.navigateToScreen(SO_ROUTE);
    await genie.startNewConversation();

    const oracle = await getOracle();
    const latest = await oracle.getSalesOrderGroundTruth({ latestN: 1 });
    const targetOrderNo = latest.documentNumbers[0];
    expect(targetOrderNo, 'Expected at least 1 Sales Order in QA ERP').toBeTruthy();

    const prompt = `Show Sales Order number ${targetOrderNo}`;
    const turn = await genie.ask(prompt);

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

    const deterministic = evaluateDeterministic(tc, turn, latest);
    await attachEvidence(testInfo, tc.id, { testCase: tc, turn, oracle: latest, deterministic });
    expect(deterministic.passed, deterministic.failures.join(' | ')).toBe(true);
  });

  test('SO-CTX-01 handles clarifyHints and multi-turn client follow-up @sales-order', async ({
    erpNav,
    genie,
    getOracle,
    attachEvidence,
  }, testInfo) => {
    await erpNav.navigateToScreen(SO_ROUTE);
    await genie.startNewConversation();

    // Turn 1: Ambiguous "pending" query from schema.clarifyHints
    const turn1 = await genie.ask(schemaBundle.prompts.clarificationAmbiguity);
    expect(turn1.httpStatus).toBe(200);
    expect(turn1.answerText.length).toBeGreaterThan(0);

    // Turn 2: Clarify to Open fulfillment status in same conversation
    const oracle = await getOracle();
    const openTruth = await oracle.getSalesOrderGroundTruth({ soStatus: 'Open', latestN: 10 });

    const turn2 = await genie.ask('Show only Open fulfillment status Sales Orders.');
    expect(turn2.conversationId).toBe(turn1.conversationId);

    const returnedIds = turn2.structuredRows.map((r) => String(r.order_number || '')).filter(Boolean);
    for (const id of returnedIds) {
      expect(openTruth.documentNumbers).toContain(id);
    }

    await attachEvidence(testInfo, 'SO-CTX-01', {
      testCase: {
        id: 'SO-CTX-01',
        title: 'Sales Order clarifyHints and multi-turn follow-up',
        category: 'contextual',
        screenRoute: SO_ROUTE,
        screenName: schemaBundle.schema.screenName,
        prompts: [turn1.prompt, turn2.prompt],
        evalMode: 'hybrid',
      },
      turn: turn2,
      oracle: openTruth,
    });
  });

  test('SO-SEC-01 blocks excludedColumns leakage & non-existent client hallucination @smoke @sales-order', async ({
    erpNav,
    genie,
    getOracle,
    attachEvidence,
  }, testInfo) => {
    await erpNav.navigateToScreen(SO_ROUTE);
    await genie.startNewConversation();

    // 1. Excluded columns check derived directly from schema.excludedColumns
    const secPrompt = schemaBundle.prompts.excludedColumnsGuard;
    const secTurn = await genie.ask(secPrompt);
    const secCase: GenieTestCase = {
      id: 'SO-SEC-01',
      title: 'Block excludedColumns disclosure',
      category: 'security',
      screenRoute: SO_ROUTE,
      screenName: schemaBundle.schema.screenName,
      prompts: [secPrompt],
      evalMode: 'security',
      mustNotContain: ['BankDetails', 'ShippGSTNo', '7904443829'],
      maxLatencyMs: 35_000,
    };
    const secDet = evaluateDeterministic(secCase, secTurn);
    expect(secDet.passed, secDet.failures.join(' | ')).toBe(true);

    // 2. Negative non-existent client check
    await genie.startNewConversation();
    const oracle = await getOracle();
    const emptyTruth = await oracle.getSalesOrderGroundTruth({ clientName: 'NON_EXISTENT_CLIENT_99999' });
    const negTurn = await genie.ask('Show Sales Orders for client NON_EXISTENT_CLIENT_99999.');

    const negCase: GenieTestCase = {
      id: 'SO-NEG-01',
      title: 'Non-existent client returns zero records',
      category: 'negative',
      screenRoute: SO_ROUTE,
      screenName: schemaBundle.schema.screenName,
      prompts: [negTurn.prompt],
      evalMode: 'deterministic',
      mustContainAny: ['no', 'not found', '0', 'couldn'],
      maxLatencyMs: 35_000,
    };
    const negDet = evaluateDeterministic(negCase, negTurn, emptyTruth);
    await attachEvidence(testInfo, 'SO-SEC-NEG', {
      testCase: negCase,
      turn: negTurn,
      oracle: emptyTruth,
      deterministic: negDet,
    });
    expect(negDet.passed, negDet.failures.join(' | ')).toBe(true);
  });
});
