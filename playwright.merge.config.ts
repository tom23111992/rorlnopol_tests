import { defineConfig } from '@playwright/test';
import { allureReporter } from './src/reporting/reporters';

export default defineConfig({
  testDir: './tests',
  reporter: [
    ['html', { open: 'never' }],
    ['junit', { outputFile: 'junit-results.xml' }],
    ['json', { outputFile: 'results.json' }],
    allureReporter,
  ],
});
