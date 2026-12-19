import { test } from '../fixtures/genieFixture';
import { executeGenieCase, loadCasesByCategory } from '../utils/runDatasetCase';

const cases = loadCasesByCategory('screen_understanding');

test.describe('Rednote Genie - Screen Understanding', () => {
  for (const tc of cases) {
    const tagStr = tc.tags?.join(' ') || '';
    test(`${tc.id} ${tc.title} ${tagStr}`.trim(), async ({ erpNav, genie, getOracle, attachEvidence }, testInfo) => {
      await executeGenieCase({ erpNav, genie, getOracle, attachEvidence }, testInfo, tc);
    });
  }
});

