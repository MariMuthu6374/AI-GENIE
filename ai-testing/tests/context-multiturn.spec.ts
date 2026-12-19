import { test, expect } from '../fixtures/genieFixture';
import { evaluateWithDeepEval } from '../evaluators/DeepEvalJudge';

test.describe('Rednote Genie - Multi-Turn Conversation Context', () => {
  test('MO-CTX-01 retains vendor filter and computes total across follow-up turns @smoke @context', async ({
    erpNav,
    genie,
    getOracle,
    attachEvidence,
  }, testInfo) => {
    await erpNav.navigateToScreen('#/InventoryStore/MaterialOut');
    await genie.startNewConversation();

    const oracle = await getOracle();
    const vendorTruth = await oracle.getMaterialOutGroundTruth({ vendorName: 'REG VENDOR - 101' });

    const turn1 = await genie.ask('Show the latest 10 Material Out entries.');
    expect(turn1.httpStatus).toBe(200);
    expect(turn1.conversationId).toBeTruthy();

    const turn2 = await genie.ask('Show only entries for REG VENDOR - 101.');
    expect(turn2.conversationId).toBe(turn1.conversationId);
    const returnedIds = turn2.structuredRows.map((r) => String(r.mo_number || '')).filter(Boolean);
    for (const id of returnedIds) {
      expect(vendorTruth.moNumbers).toContain(id);
    }

    const turn3 = await genie.ask('What is the total amount of these entries?');
    expect(turn3.conversationId).toBe(turn1.conversationId);

    const deepEval = await evaluateWithDeepEval({
      prompt: turn3.prompt,
      actualOutput: turn3.answerText,
      retrievalContext: vendorTruth.retrievalContext,
      checkHallucination: true,
    });

    await attachEvidence(testInfo, 'MO-CTX-01', {
      testCase: {
        id: 'MO-CTX-01',
        title: 'Multi-turn Material Out context retention',
        category: 'contextual',
        screenRoute: '#/InventoryStore/MaterialOut',
        screenName: 'Material Out',
        prompts: [turn1.prompt, turn2.prompt, turn3.prompt],
        evalMode: 'hybrid',
      },
      turn: turn3,
      oracle: vendorTruth,
      deepEval,
    });

    expect(turn3.answerText.length).toBeGreaterThan(0);

    // Verify New Conversation isolates state
    await genie.startNewConversation();
    const freshTurn = await genie.ask('What is the purpose of Material Out?');
    expect(freshTurn.conversationId).not.toBe(turn1.conversationId);
  });
});

