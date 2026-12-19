import * as fs from 'fs';
import * as path from 'path';
import { test } from '@playwright/test';
import type { FullConfig, FullResult, Reporter, Suite } from '@playwright/test/reporter';

export interface AiGenieStepRecord {
  stepNo: number;
  name: string;
  status: 'PASS' | 'FAIL' | 'SKIP';
  durationMs: number;
  details?: string;
}

export interface AiGenieCaseRecord {
  id: string;
  title: string;
  category: string;
  screenName: string;
  screenRoute: string;
  status: 'PASS' | 'FAIL';
  durationMs: number;
  prompts: string[];
  responsePreview: string;
  structuredRowCount?: number;
  oracleSummary?: string;
  failures: string[];
  steps: AiGenieStepRecord[];
  screenshotFile?: string;
  model?: string;
  totalTokens?: number;
  timestamp: string;
}

const REPORT_DIR = path.resolve(__dirname, '../../reports/ai-genie-report');
const SCREENSHOTS_DIR = path.join(REPORT_DIR, 'screenshots');

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Standalone AI Genie QA Report collector & HTML/JSON generator.
 * Maintained separately from Playwright's built-in HTML report.
 */
export class AiGenieReportCollector {
  private readonly cases: AiGenieCaseRecord[] = [];
  private readonly suiteName: string;
  private readonly startedAt = new Date().toISOString();

  constructor(suiteName: string) {
    this.suiteName = suiteName;
  }

  /**
   * Executes a Playwright test.step while recording step status, timing, and details for the AI Genie Report.
   */
  async runStep<T>(
    steps: AiGenieStepRecord[],
    name: string,
    fn: () => Promise<T>,
    detailsFn?: (result: T) => string
  ): Promise<T> {
    const start = Date.now();
    const stepNo = steps.length + 1;
    try {
      const result = await test.step(name, fn);
      steps.push({
        stepNo,
        name,
        status: 'PASS',
        durationMs: Date.now() - start,
        details: detailsFn ? detailsFn(result) : undefined,
      });
      return result;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      steps.push({
        stepNo,
        name,
        status: 'FAIL',
        durationMs: Date.now() - start,
        details: msg.slice(0, 400),
      });
      throw err;
    }
  }

  recordCase(record: AiGenieCaseRecord): void {
    // Load existing cases from disk so Playwright worker restarts on failure never erase prior PASS/FAIL cases
    const jsonPath = path.join(REPORT_DIR, 'summary.json');
    if (fs.existsSync(jsonPath)) {
      try {
        const existing = JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as {
          cases?: AiGenieCaseRecord[];
        };
        if (Array.isArray(existing.cases)) {
          for (const prev of existing.cases) {
            if (!this.cases.some((c) => c.id === prev.id)) {
              this.cases.push(prev);
            }
          }
        }
      } catch {
        // Ignore corrupt/partial file and rebuild from current cases
      }
    }

    const idx = this.cases.findIndex((c) => c.id === record.id);
    if (idx >= 0) {
      this.cases[idx] = record;
    } else {
      this.cases.push(record);
    }
    this.cases.sort((a, b) => a.id.localeCompare(b.id));
    this.writeReport();
  }

  saveScreenshot(caseId: string, pngBuffer: Buffer): string {
    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    const fileName = `${caseId.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
    fs.writeFileSync(path.join(SCREENSHOTS_DIR, fileName), pngBuffer);
    return `screenshots/${fileName}`;
  }

  writeReport(): { htmlPath: string; jsonPath: string } {
    fs.mkdirSync(REPORT_DIR, { recursive: true });

    const total = this.cases.length;
    const passed = this.cases.filter((c) => c.status === 'PASS').length;
    const failed = total - passed;
    const passRate = total > 0 ? ((passed / total) * 100).toFixed(1) : '0.0';
    const totalDurationMs = this.cases.reduce((sum, c) => sum + c.durationMs, 0);

    const summary = {
      suiteName: this.suiteName,
      startedAt: this.startedAt,
      generatedAt: new Date().toISOString(),
      totals: { total, passed, failed, passRate: Number(passRate), totalDurationMs },
      cases: this.cases,
    };

    const jsonPath = path.join(REPORT_DIR, 'summary.json');
    fs.writeFileSync(jsonPath, JSON.stringify(summary, null, 2), 'utf-8');

    const htmlPath = path.join(REPORT_DIR, 'index.html');
    fs.writeFileSync(htmlPath, this.renderHtml(summary), 'utf-8');

    return { htmlPath, jsonPath };
  }

  private renderHtml(summary: {
    suiteName: string;
    startedAt: string;
    generatedAt: string;
    totals: { total: number; passed: number; failed: number; passRate: number; totalDurationMs: number };
    cases: AiGenieCaseRecord[];
  }): string {
    const cardsHtml = summary.cases
      .map((c, idx) => {
        const stepsRows = c.steps
          .map(
            (s) => `
              <tr>
                <td>${s.stepNo}</td>
                <td>${escapeHtml(s.name)}</td>
                <td><span class="badge badge-${s.status.toLowerCase()}">${s.status}</span></td>
                <td>${s.durationMs} ms</td>
                <td class="mono">${escapeHtml(s.details || '-')}</td>
              </tr>`
          )
          .join('');

        const failuresHtml =
          c.failures.length > 0
            ? `<div class="failure-box"><strong>Failure Details:</strong><ul>${c.failures
                .map((f) => `<li>${escapeHtml(f)}</li>`)
                .join('')}</ul></div>`
            : '';

        const screenshotHtml = c.screenshotFile
          ? `<div class="shot-wrap"><a href="${escapeHtml(c.screenshotFile)}" target="_blank"><img src="${escapeHtml(
              c.screenshotFile
            )}" alt="${escapeHtml(c.id)} screenshot" /></a></div>`
          : '';

        return `
        <article class="case-card" data-status="${c.status}" data-category="${escapeHtml(c.category)}">
          <div class="case-head" onclick="toggleCase(${idx})">
            <div class="case-title-wrap">
              <span class="badge badge-${c.status.toLowerCase()}">${c.status}</span>
              <span class="case-id">${escapeHtml(c.id)}</span>
              <span class="case-title">${escapeHtml(c.title)}</span>
            </div>
            <div class="case-meta">
              <span class="pill">${escapeHtml(c.category)}</span>
              <span class="pill">${escapeHtml(c.screenName)}</span>
              <span>${c.durationMs} ms</span>
              <span class="chevron" id="chev-${idx}">▼</span>
            </div>
          </div>
          <div class="case-body ${c.status === 'FAIL' ? 'open' : ''}" id="body-${idx}">
            ${failuresHtml}
            <div class="grid-2">
              <div>
                <h4>Prompts Sent</h4>
                <ul class="prompt-list">${c.prompts.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>
                <h4>Genie Response Preview</h4>
                <pre class="resp-box">${escapeHtml(c.responsePreview || '(empty)')}</pre>
                <div class="meta-line">
                  <span><strong>Route:</strong> ${escapeHtml(c.screenRoute)}</span>
                  <span><strong>Structured Rows:</strong> ${c.structuredRowCount ?? 0}</span>
                  <span><strong>Model:</strong> ${escapeHtml(c.model || 'N/A')}</span>
                  <span><strong>Tokens:</strong> ${c.totalTokens ?? 'N/A'}</span>
                </div>
                ${c.oracleSummary ? `<div class="oracle-box"><strong>ERP Oracle:</strong> ${escapeHtml(c.oracleSummary)}</div>` : ''}
              </div>
              <div>
                ${screenshotHtml}
              </div>
            </div>
            <h4>Test Steps (${c.steps.length})</h4>
            <table class="steps-table">
              <thead>
                <tr><th>#</th><th>Step</th><th>Status</th><th>Duration</th><th>Details</th></tr>
              </thead>
              <tbody>${stepsRows}</tbody>
            </table>
          </div>
        </article>`;
      })
      .join('\n');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AI Genie QA Report - ${escapeHtml(summary.suiteName)}</title>
  <style>
    :root { --bg:#0f172a; --card:#1e293b; --surface:#111827; --text:#f1f5f9; --muted:#94a3b8; --border:#334155; --pass:#16a34a; --fail:#dc2626; --brand:#ce2d42; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:Inter,Segoe UI,Arial,sans-serif; background:var(--bg); color:var(--text); padding:24px; }
    header { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:20px; border-bottom:1px solid var(--border); padding-bottom:16px; }
    h1 { margin:0; font-size:22px; }
    .sub { color:var(--muted); font-size:13px; margin-top:4px; }
    .kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:12px; margin-bottom:20px; }
    .kpi { background:var(--card); border:1px solid var(--border); border-radius:10px; padding:14px 16px; }
    .kpi .label { font-size:12px; color:var(--muted); text-transform:uppercase; }
    .kpi .val { font-size:26px; font-weight:700; margin-top:4px; }
    .kpi.pass .val { color:#4ade80; }
    .kpi.fail .val { color:#f87171; }
    .toolbar { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:16px; }
    .btn { background:var(--card); color:var(--text); border:1px solid var(--border); padding:8px 14px; border-radius:8px; cursor:pointer; font-size:13px; }
    .btn.active { background:var(--brand); border-color:var(--brand); }
    .search { margin-left:auto; background:var(--surface); color:var(--text); border:1px solid var(--border); padding:8px 12px; border-radius:8px; min-width:240px; }
    .case-card { background:var(--card); border:1px solid var(--border); border-radius:10px; margin-bottom:12px; overflow:hidden; }
    .case-head { display:flex; justify-content:space-between; align-items:center; padding:14px 16px; cursor:pointer; gap:12px; }
    .case-head:hover { background:rgba(255,255,255,0.03); }
    .case-title-wrap { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
    .case-id { font-weight:700; color:#e2e8f0; }
    .case-title { font-weight:500; }
    .case-meta { display:flex; align-items:center; gap:8px; font-size:12px; color:var(--muted); }
    .pill { background:var(--surface); border:1px solid var(--border); padding:2px 8px; border-radius:999px; }
    .badge { font-size:11px; font-weight:700; padding:3px 8px; border-radius:6px; text-transform:uppercase; }
    .badge-pass { background:rgba(22,163,74,0.2); color:#4ade80; border:1px solid rgba(74,222,128,0.35); }
    .badge-fail { background:rgba(220,38,38,0.2); color:#f87171; border:1px solid rgba(248,113,113,0.35); }
    .case-body { display:none; padding:16px; border-top:1px solid var(--border); background:var(--surface); }
    .case-body.open { display:block; }
    .grid-2 { display:grid; grid-template-columns:1.2fr 0.8fr; gap:16px; margin-bottom:14px; }
    @media (max-width: 900px) { .grid-2 { grid-template-columns:1fr; } }
    h4 { margin:0 0 8px 0; font-size:13px; color:#cbd5e1; text-transform:uppercase; letter-spacing:0.4px; }
    .prompt-list { margin:0 0 12px 0; padding-left:18px; font-size:13px; }
    .resp-box { background:#0b1220; border:1px solid var(--border); border-radius:8px; padding:10px; white-space:pre-wrap; font-size:12.5px; max-height:220px; overflow:auto; }
    .meta-line { display:flex; flex-wrap:wrap; gap:14px; font-size:12px; color:var(--muted); margin-top:8px; }
    .oracle-box { margin-top:8px; padding:8px 10px; border-radius:8px; background:rgba(56,189,248,0.1); border:1px solid rgba(56,189,248,0.3); font-size:12.5px; }
    .failure-box { margin-bottom:12px; padding:10px 12px; border-radius:8px; background:rgba(220,38,38,0.14); border:1px solid rgba(248,113,113,0.4); color:#fecaca; font-size:13px; }
    .failure-box ul { margin:6px 0 0 0; padding-left:18px; }
    .shot-wrap img { width:100%; border-radius:8px; border:1px solid var(--border); }
    .steps-table { width:100%; border-collapse:collapse; font-size:12.5px; }
    .steps-table th, .steps-table td { border:1px solid var(--border); padding:8px 10px; text-align:left; vertical-align:top; }
    .steps-table th { background:var(--card); color:#cbd5e1; }
    .mono { font-family:Consolas,monospace; font-size:12px; color:#cbd5e1; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Rednote AI Genie — Automated QA Report</h1>
      <div class="sub">Suite: ${escapeHtml(summary.suiteName)} | Generated: ${escapeHtml(summary.generatedAt)}</div>
    </div>
  </header>

  <section class="kpis">
    <div class="kpi"><div class="label">Total Cases</div><div class="val">${summary.totals.total}</div></div>
    <div class="kpi pass"><div class="label">Passed</div><div class="val">${summary.totals.passed}</div></div>
    <div class="kpi fail"><div class="label">Failed</div><div class="val">${summary.totals.failed}</div></div>
    <div class="kpi"><div class="label">Pass Rate</div><div class="val">${summary.totals.passRate}%</div></div>
    <div class="kpi"><div class="label">Duration</div><div class="val">${(summary.totals.totalDurationMs / 1000).toFixed(1)}s</div></div>
  </section>

  <div class="toolbar">
    <button class="btn active" onclick="filterStatus('ALL', this)">All (${summary.totals.total})</button>
    <button class="btn" onclick="filterStatus('PASS', this)">Passed (${summary.totals.passed})</button>
    <button class="btn" onclick="filterStatus('FAIL', this)">Failed (${summary.totals.failed})</button>
    <input class="search" type="text" placeholder="Filter by ID, title, category..." oninput="filterText(this.value)" />
  </div>

  <main id="cases">
    ${cardsHtml}
  </main>

  <script>
    let activeStatus = 'ALL';
    let searchTerm = '';
    function toggleCase(i) {
      document.getElementById('body-' + i).classList.toggle('open');
    }
    function applyFilters() {
      document.querySelectorAll('.case-card').forEach(el => {
        const st = el.getAttribute('data-status');
        const txt = el.innerText.toLowerCase();
        const matchStatus = activeStatus === 'ALL' || st === activeStatus;
        const matchText = !searchTerm || txt.includes(searchTerm);
        el.style.display = (matchStatus && matchText) ? '' : 'none';
      });
    }
    function filterStatus(status, btn) {
      activeStatus = status;
      document.querySelectorAll('.toolbar .btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyFilters();
    }
    function filterText(val) {
      searchTerm = (val || '').toLowerCase();
      applyFilters();
    }
  </script>
</body>
</html>`;
  }
}

/**
 * Playwright Reporter hook that resets the AI Genie Report at the start of a run
 * and logs the final HTML/JSON report path automatically once all specs complete.
 */
export default class AiGeniePlaywrightReporter implements Reporter {
  onBegin(_config: FullConfig, _suite: Suite): void {
    fs.mkdirSync(REPORT_DIR, { recursive: true });
    const jsonPath = path.join(REPORT_DIR, 'summary.json');
    if (fs.existsSync(jsonPath)) {
      fs.unlinkSync(jsonPath);
    }
  }

  onEnd(_result: FullResult): void {
    const htmlPath = path.join(REPORT_DIR, 'index.html');
    const jsonPath = path.join(REPORT_DIR, 'summary.json');
    if (fs.existsSync(htmlPath)) {
      console.log(`\n[AI Genie Report] Ready -> ${htmlPath}`);
      console.log(`[AI Genie Report] JSON  -> ${jsonPath}`);
    }
  }
}
