import type { NewField, NewUser } from '@api';
import { buildField } from '@data/factories/farm.factory';
import { expect, test } from '@fixtures';

test.describe('Farm page', { tag: '@e2e' }, () => {
  let fields: NewField[];
  let user: NewUser;

  test.beforeEach(async ({ createUser }) => {
    fields = [buildField(), buildField()];
    user = await createUser({ role: 'farmer', fields });
  });

  test('fields created through the API are listed on the farm page', async ({
    loginPage,
    farmPage,
    uiStep,
  }) => {
    await uiStep('user logs in and opens the farm page', async () => {
      await loginPage.openAndLoginAs(user);
      await farmPage.open();
    });

    await uiStep('every field is listed', async () => {
      for (const field of fields) {
        await expect(farmPage.fieldCard(field.name)).toBeVisible();
      }
    });
  });
});
