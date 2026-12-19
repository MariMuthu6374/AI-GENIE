# Rednote ERP — Automated AI Assistant (Genie) Testing Framework

Playwright TypeScript + Promptfoo + DeepEval automated QA framework for **Rednote Genie** on `https://erpqa.rednote.in/`.

## Architecture
- **Playwright POM (`pages/GenieWidgetPage.ts`, `pages/ErpNavigator.ts`)**: Logs into ERP QA (`auth/erpqa.storageState.json`), navigates reliably to ERP routes (e.g. `#/InventoryStore/MaterialOut`), drives the Rednote Genie drawer (`button.genie-fab`, `textarea.genie-composer-input`, `button.genie-send-btn`), and intercepts `/API/sales-crm/Genie/ChatStream` SSE events (`metadata.data`, `row_count`, `usage`, `latency_ms`).
- **Ground-Truth Oracle (`ai-testing/oracles/ErpApiOracle.ts`)**: Queries live ERP endpoints (e.g. `/API/sales-crm/JobOrder/GetAllMaterialOut`) to verify completeness beyond pagination, exact document IDs, vendor/date filters, and totals.
- **Evaluators**:
  - `DeterministicEvaluator.ts`: Exact document numbers, row counts, totals, SLA latency, forbidden leak patterns.
  - `DeepEvalJudge.ts`: DeepEval TypeScript SDK (`AnswerRelevancyMetric`, `FaithfulnessMetric`, `HallucinationMetric`) when `OPENAI_API_KEY` is configured.
- **Promptfoo (`ai-testing/promptfoo/`)**: Bulk functional regression (`promptfooconfig.yaml`) and automated security red-teaming (`redteam.yaml`) using `ai-testing/providers/playwrightGenieProvider.ts`.

## Quick Commands
```bash
# 1. Authenticate & cache ERP session
npm run auth:setup

# 2. Run smoke suite across all categories (UI + Live ERP Oracle)
npm run ai:smoke

# 3. Run full Playwright AI Genie functional suite
npm run ai:functional

# 4. Run Promptfoo bulk regression & view interactive report
npm run ai:eval
npm run ai:eval:view

# 5. Run Promptfoo Red-Team security scan (QA environment only; requires OPENAI_API_KEY for adversarial generator)
npm run ai:redteam

# 6. Open Playwright HTML report with screenshots & JSON diffs
npm run ai:report
```

## Adding a New ERP Screen
1. Add screen metadata (purpose, fields, actions) to `ai-testing/datasets/screens.manifest.json`.
2. Add an oracle method in `ai-testing/oracles/ErpApiOracle.ts` for that module's list/detail endpoint.
3. Add JSON test cases in `ai-testing/datasets/` and run `npm run ai:functional`.

