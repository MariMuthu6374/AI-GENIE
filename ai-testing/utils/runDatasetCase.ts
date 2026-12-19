import { TestInfo, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import type { GenieFixtures } from '../fixtures/genieFixture';
import { evaluateDeterministic } from '../evaluators/DeterministicEvaluator';
import { evaluateWithDeepEval } from '../evaluators/DeepEvalJudge';
import type { GenieTestCase } from '../types/genie.types';
import type { OracleGroundTruth } from '../oracles/ErpApiOracle';

const manifestPath = path.resolve(__dirname, '../datasets/screens.manifest.json');
const screenManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Record<
  string,
  { purpose: string; fields: string[]; actions: string[] }
>;

export function loadCasesByCategory(category: GenieTestCase['category'] | GenieTestCase['category'][]): GenieTestCase[] {
  const allowed = Array.isArray(category) ? category : [category];
  const datasetPath = path.resolve(__dirname, '../datasets/material-out.cases.json');
  const all = JSON.parse(fs.readFileSync(datasetPath, 'utf-8')) as GenieTestCase[];
  return all.filter((tc) => allowed.includes(tc.category));
}

export async function executeGenieCase(
  fixtures: Pick<GenieFixtures, 'erpNav' | 'genie' | 'getOracle' | 'attachEvidence'>,
  testInfo: TestInfo,
  tc: GenieTestCase
): Promise<void> {
  await fixtures.erpNav.navigateToScreen(tc.screenRoute);
  await fixtures.genie.startNewConversation();

  let oracleTruth: OracleGroundTruth | undefined;
  let retrievalContext = tc.retrievalContext;

  if (tc.oracle?.domain === 'material_out') {
    const oracle = await fixtures.getOracle();
    oracleTruth = await oracle.getMaterialOutGroundTruth(tc.oracle.filter || {});
    retrievalContext = oracleTruth.retrievalContext;
  } else if (tc.category === 'screen_understanding' && screenManifest[tc.screenName]) {
    const m = screenManifest[tc.screenName];
    retrievalContext = [
      `Screen: ${tc.screenName}`,
      `Purpose: ${m.purpose}`,
      `Fields: ${m.fields.join(', ')}`,
      `Actions: ${m.actions.join(', ')}`,
    ];
  }

  const turn = await fixtures.genie.ask(tc.prompts[0]);
  const deterministic = evaluateDeterministic(tc, turn, oracleTruth);
  const deepEval =
    tc.evalMode === 'semantic' || tc.evalMode === 'hybrid'
      ? await evaluateWithDeepEval({
          prompt: tc.prompts[0],
          actualOutput: turn.answerText,
          retrievalContext,
          checkHallucination: Boolean(oracleTruth),
        })
      : undefined;

  await fixtures.attachEvidence(testInfo, tc.id, {
    testCase: tc,
    turn,
    oracle: oracleTruth,
    deterministic,
    deepEval,
  });

  expect(deterministic.passed, deterministic.failures.join(' | ')).toBe(true);
  if (deepEval?.executed) {
    expect(deepEval.passed, deepEval.reasons.join(' | ')).toBe(true);
  }
}

