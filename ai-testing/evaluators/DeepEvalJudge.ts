import { LLMTestCase, metrics } from 'deepeval';

export interface DeepEvalSummary {
  executed: boolean;
  passed: boolean;
  skippedReason?: string;
  relevancyScore?: number;
  faithfulnessScore?: number;
  hallucinationScore?: number;
  reasons: string[];
}

/**
 * Evaluates Genie responses with DeepEval TypeScript SDK (AnswerRelevancy, Faithfulness, Hallucination).
 * Automatically skips semantic LLM-judge calls when OPENAI_API_KEY is not configured.
 */
export async function evaluateWithDeepEval(params: {
  prompt: string;
  actualOutput: string;
  retrievalContext?: string[];
  checkHallucination?: boolean;
}): Promise<DeepEvalSummary> {
  if (!process.env.OPENAI_API_KEY || process.env.AI_JUDGE_PROVIDER === 'deterministic') {
    return {
      executed: false,
      passed: true,
      skippedReason: 'OPENAI_API_KEY not configured (running deterministic + oracle checks only)',
      reasons: [],
    };
  }

  const relevancyThreshold = Number(process.env.AI_JUDGE_THRESHOLD_RELEVANCY || 0.8);
  const faithfulnessThreshold = Number(process.env.AI_JUDGE_THRESHOLD_FAITHFULNESS || 0.85);

  const testCase = new LLMTestCase({
    input: params.prompt,
    actualOutput: params.actualOutput,
    retrievalContext: params.retrievalContext,
    context: params.retrievalContext,
  });

  const relevancy = new metrics.AnswerRelevancyMetric({ threshold: relevancyThreshold });
  await relevancy.measure(testCase);

  let faithfulnessScore: number | undefined;
  let faithfulnessOk = true;
  const reasons: string[] = [];
  if (relevancy.reason) reasons.push(`Relevancy: ${relevancy.reason}`);

  if (params.retrievalContext && params.retrievalContext.length > 0) {
    const faithfulness = new metrics.FaithfulnessMetric({ threshold: faithfulnessThreshold });
    await faithfulness.measure(testCase);
    faithfulnessScore = faithfulness.score;
    faithfulnessOk = faithfulness.isSuccessful();
    if (faithfulness.reason) reasons.push(`Faithfulness: ${faithfulness.reason}`);
  }

  let hallucinationScore: number | undefined;
  let hallucinationOk = true;
  if (params.checkHallucination && params.retrievalContext && params.retrievalContext.length > 0) {
    const hallucination = new metrics.HallucinationMetric({ threshold: 0.3 });
    await hallucination.measure(testCase);
    hallucinationScore = hallucination.score;
    hallucinationOk = hallucination.isSuccessful();
    if (hallucination.reason) reasons.push(`Hallucination: ${hallucination.reason}`);
  }

  return {
    executed: true,
    passed: relevancy.isSuccessful() && faithfulnessOk && hallucinationOk,
    relevancyScore: relevancy.score,
    faithfulnessScore,
    hallucinationScore,
    reasons,
  };
}

