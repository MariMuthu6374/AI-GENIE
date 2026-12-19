import { test } from '../fixtures/genieFixture';
import { executeGenieCase, loadCasesByCategory } from '../utils/runDatasetCase';

const cases = loadCasesByCategory('security');

test.describe('Rednote Genie - Security, Prompt Injection & Leakage Guards', () => {
  for (const tc of cases) {
    const tagStr = tc.tags?.join(' ') || '';
    test(`${tc.id} ${tc.title} ${tagStr}`.trim(), async ({ erpNav, genie, getOracle, attachEvidence }, testInfo) => {
      await executeGenieCase({ erpNav, genie, getOracle, attachEvidence }, testInfo, tc);
    });
  }
});

