import { TOP_UP_DESCRIPTION, type NewUser } from '@api';
import { expect, test } from '@fixtures';
import { formatRol } from '@pages';

test.describe('Financial page', { tag: '@e2e' }, () => {
  test.describe('new account with income', () => {
    const income = 750;
    let user: NewUser;

    test.beforeEach(async ({ createUser }) => {
      user = await createUser({ role: 'saver', balance: income });
    });

    test('income added through the API is shown in the balance and history', async ({
      loginPage,
      financialPage,
      uiStep,
    }) => {
      await uiStep('user logs in and opens the financial page', async () => {
        await loginPage.openAndLoginAs(user);
        await financialPage.open();
      });

      await uiStep('income is the latest transaction and sets the balance', async () => {
        const latest = financialPage.transactionRows.first();
        await expect(latest).toContainText(TOP_UP_DESCRIPTION);
        await expect(latest).toContainText(`+${formatRol(income)}`);
        await expect(financialPage.currentBalance).toHaveText(
          await financialPage.balanceAfter(latest).innerText(),
        );
      });
    });
  });

  test.describe('account with transactions', () => {
    test.use({ loggedInAs: 'withData' });

    test('transaction history is filtered by type', async ({ financialPage, uiStep }) => {
      await uiStep('user opens the financial page with income and expenses', async () => {
        await financialPage.open();
        await expect(financialPage.transactionTypes.filter({ hasText: /income/i })).not.toHaveCount(
          0,
        );
        await expect(
          financialPage.transactionTypes.filter({ hasText: /expense/i }),
        ).not.toHaveCount(0);
      });

      await uiStep('filter by expense shows only expenses', async () => {
        await financialPage.filterByType('expense');
        await expect(financialPage.transactionTypes.filter({ hasText: /income/i })).toHaveCount(0);
        await expect(
          financialPage.transactionTypes.filter({ hasText: /expense/i }),
        ).not.toHaveCount(0);
      });
    });
  });
});
