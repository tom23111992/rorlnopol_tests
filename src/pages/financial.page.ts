import type { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

export type TransactionType = 'income' | 'expense' | 'transfer';

export class FinancialPage extends BasePage {
  readonly path = '/financial.html';
  readonly currentBalance: Locator;
  readonly transactions: Locator;
  readonly transactionRows: Locator;
  readonly transactionTypes: Locator;
  readonly typeFilter: Locator;

  constructor(page: Page) {
    super(page);
    this.currentBalance = page.locator('#current-balance');
    this.transactions = page.locator('#transactions-container');
    this.transactionRows = this.transactions.locator('tbody tr');
    this.transactionTypes = this.transactionRows.locator('.transaction-type');
    this.typeFilter = page.locator('#filter-type');
  }

  balanceAfter(row: Locator): Locator {
    return row.locator('td').last();
  }

  async filterByType(type: TransactionType): Promise<void> {
    await this.typeFilter.selectOption(type);
  }
}
