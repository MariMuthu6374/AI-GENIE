import { defineConfig, devices } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '.env') });

const ERP_URL = process.env.ERP_URL || 'https://erpqa.rednote.in';

export default defineConfig({
  testDir: './ai-testing/tests',
  fullyParallel: false, // Sequential by default to avoid session/chat conflicts on QA ERP
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 90_000,
  expect: {
    timeout: 20_000,
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/playwright-report', open: 'never' }],
    ['json', { outputFile: 'reports/playwright-results.json' }],
    ['junit', { outputFile: 'reports/junit-results.xml' }],
    ['./ai-testing/reporting/AiGenieReportGenerator.ts'],
  ],
  use: {
    baseURL: ERP_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    viewport: { width: 1440, height: 900 },
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'auth-setup',
      testMatch: /auth\.setup\.ts/,
      use: {
        ...devices['Desktop Chrome'],
      },
    },
    {
      name: 'discover',
      testMatch: /discover-genie\.spec\.ts/,
      dependencies: ['auth-setup'],
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'auth/erpqa.storageState.json',
      },
    },
    {
      name: 'ai-genie',
      testIgnore: [/auth\.setup\.ts/, /discover-genie\.spec\.ts/],
      dependencies: ['auth-setup'],
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'auth/erpqa.storageState.json',
      },
    },
  ],
});
