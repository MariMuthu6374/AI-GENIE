import { test as base, TestInfo } from '@playwright/test';
import { ErpNavigator } from '../../pages/ErpNavigator';
import { GenieWidgetPage } from '../../pages/GenieWidgetPage';
import { ErpApiOracle, OracleGroundTruth } from '../oracles/ErpApiOracle';
import { evaluateDeterministic } from '../evaluators/DeterministicEvaluator';
import { evaluateWithDeepEval } from '../evaluators/DeepEvalJudge';
import type { GenieTestCase, GenieTurnResult } from '../types/genie.types';

export interface GenieFixtures {
  erpNav: ErpNavigator;
  genie: GenieWidgetPage;
  getOracle: () => Promise<ErpApiOracle>;
  attachEvidence: (
    testInfo: TestInfo,
    label: string,
    payload: {
      testCase: GenieTestCase;
      turn: GenieTurnResult;
      oracle?: OracleGroundTruth;
      deterministic?: ReturnType<typeof evaluateDeterministic>;
      deepEval?: Awaited<ReturnType<typeof evaluateWithDeepEval>>;
    }
  ) => Promise<void>;
}

export const test = base.extend<GenieFixtures>({
  erpNav: async ({ page }, use) => {
    await use(new ErpNavigator(page));
  },
  genie: async ({ page }, use) => {
    await use(new GenieWidgetPage(page));
  },
  getOracle: async ({ page }, use) => {
    const nav = new ErpNavigator(page);
    await use(async () => {
      const meta = await nav.getSessionMeta();
      return new ErpApiOracle(page.request, meta);
    });
  },
  attachEvidence: async ({ page }, use) => {
    await use(async (testInfo, label, payload) => {
      await testInfo.attach(`${label}-evaluation.json`, {
        body: Buffer.from(JSON.stringify(payload, null, 2), 'utf-8'),
        contentType: 'application/json',
      });
      const screenshot = await page.screenshot({ fullPage: false });
      await testInfo.attach(`${label}-screenshot.png`, {
        body: screenshot,
        contentType: 'image/png',
      });
    });
  },
});

export { expect } from '@playwright/test';

