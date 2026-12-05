import type { ReporterDescription } from '@playwright/test';

export const ALLURE_RESULTS_DIR = 'allure-results';

export const allureReporter: ReporterDescription = [
  'allure-playwright',
  { resultsDir: ALLURE_RESULTS_DIR, detail: false },
];
