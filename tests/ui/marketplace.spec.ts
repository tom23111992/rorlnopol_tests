import type { NewField, NewUser } from '@api';
import { config } from '@config';
import { buildField } from '@data/factories/farm.factory';
import {
  INSUFFICIENT_FUNDS_MESSAGE,
  OFFER_CREATED_MESSAGE,
  PURCHASE_SUCCESS_MESSAGE,
  PURCHASE_TIMEOUT,
} from '@data/marketplace.data';
import { expect, test } from '@fixtures';

test.describe('Marketplace', { tag: '@e2e' }, () => {
  test.describe('between users', () => {
    const price = 250;
    const buyerFunds = 1000;
    let field: NewField;
    let seller: NewUser;
    let buyer: NewUser;

    test.beforeEach(async ({ createUser }) => {
      field = buildField(7);
      seller = await createUser({ role: 'seller', fields: [field] });
      buyer = await createUser({ role: 'buyer', balance: buyerFunds });
    });

    test('user sells a field to another user', async ({ openSession, uiStep }) => {
      const sellerApp = await openSession('seller');
      const buyerApp = await openSession('buyer');
      let sellerBalanceBefore = 0;
      let buyerBalanceBefore = 0;

      await uiStep(
        'seller offers an unassigned field for sale',
        async () => {
          await sellerApp.loginPage.openAndLoginAs(seller);
          await sellerApp.farmPage.open();
          await expect(sellerApp.farmPage.fieldCard(field.name)).toBeVisible();
          await sellerApp.marketplacePage.open();
          sellerBalanceBefore = await sellerApp.marketplacePage.readBalance();
          await sellerApp.marketplacePage.createOffer({
            itemType: 'field',
            itemName: field.name,
            price,
          });
          await expect(
            sellerApp.marketplacePage.notifications.successWith(OFFER_CREATED_MESSAGE),
          ).toBeVisible();
        },
        { showApiCalls: ['POST /v1/marketplace/offers'] },
      );

      await uiStep(
        'buyer finds the offer and buys the field',
        async () => {
          await buyerApp.loginPage.openAndLoginAs(buyer);
          await buyerApp.marketplacePage.open();
          buyerBalanceBefore = await buyerApp.marketplacePage.readBalance();
          expect(buyerBalanceBefore).toBeGreaterThanOrEqual(buyerFunds);
          await buyerApp.marketplacePage.filterOffers(field.name);
          const offer = buyerApp.marketplacePage.offerCard(field.name);
          await expect(offer).toContainText(`${String(price)} ROL`);
          await buyerApp.marketplacePage.buy(offer);
          await expect(
            buyerApp.marketplacePage.notifications.successWith(PURCHASE_SUCCESS_MESSAGE),
          ).toBeVisible({ timeout: PURCHASE_TIMEOUT });
          await expect
            .poll(() => buyerApp.marketplacePage.readBalance())
            .toBe(buyerBalanceBefore - price);
        },
        { showApiCalls: ['POST /v1/marketplace/buy'] },
      );

      await uiStep('field ownership and balances are updated', async () => {
        await buyerApp.farmPage.open();
        await expect(buyerApp.farmPage.fieldCard(field.name)).toBeVisible();
        await sellerApp.farmPage.open();
        await expect(sellerApp.farmPage.fieldCard(field.name)).toBeHidden();
        await sellerApp.marketplacePage.open();
        await expect
          .poll(() => sellerApp.marketplacePage.readBalance())
          .toBe(sellerBalanceBefore + price);
      });
    });
  });

  test('purchase is blocked when the user has insufficient funds', async ({
    loginPage,
    marketplacePage,
    financialPage,
    uiStep,
  }) => {
    const offer = marketplacePage.offers.first();
    let balance = 0;

    await uiStep('user logs in and picks an offer above the balance', async () => {
      await loginPage.openAndLoginAs(config.users.empty);
      await marketplacePage.open();
      balance = await marketplacePage.readBalance();
      expect(await marketplacePage.readPrice(offer)).toBeGreaterThan(balance);
    });

    await uiStep(
      'purchase is blocked with an error',
      async () => {
        await marketplacePage.buy(offer);
        await expect(
          marketplacePage.notifications.errorWith(INSUFFICIENT_FUNDS_MESSAGE),
        ).toBeVisible({ timeout: PURCHASE_TIMEOUT });
        await expect.poll(() => marketplacePage.readBalance()).toBe(balance);
      },
      { showApiCalls: ['POST /v1/marketplace/buy'] },
    );

    await uiStep('balance and transaction history are available', async () => {
      await financialPage.open();
      await expect(financialPage.currentBalance).toBeVisible();
      await expect(financialPage.transactions).toBeVisible();
    });
  });

  test.describe('browsing offers', () => {
    test.use({ loggedInAs: 'empty' });

    test('offers are filtered by text', async ({ marketplacePage, uiStep }) => {
      const animalType = 'horse';

      await uiStep('user opens the marketplace with offers of different items', async () => {
        await marketplacePage.open();
        await expect(marketplacePage.offerCard(animalType)).not.toHaveCount(0);
        await expect(marketplacePage.offers.filter({ hasNotText: animalType })).not.toHaveCount(0);
      });

      await uiStep(`filter "${animalType}" shows only matching offers`, async () => {
        await marketplacePage.filterOffers(animalType);
        await expect(marketplacePage.offers.filter({ hasNotText: animalType })).toHaveCount(0);
        await expect(marketplacePage.offerCard(animalType)).not.toHaveCount(0);
      });
    });
  });
});
