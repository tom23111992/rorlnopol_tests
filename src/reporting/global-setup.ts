import { rmSync } from 'node:fs';
import { ALLURE_RESULTS_DIR } from './reporters';

export default function globalSetup(): void {
  rmSync(ALLURE_RESULTS_DIR, { recursive: true, force: true });
}
