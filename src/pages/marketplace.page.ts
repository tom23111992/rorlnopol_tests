import type { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';
import { ConfirmationModalComponent } from './components/confirmation-modal.component';
import { NotificationComponent } from './components/notification.component';
import { parseRol } from './utils/rol';
import { selectOptionContaining } from './utils/select-option';

export interface NewOffer {
  itemType: 'field' | 'animal';
  itemName: string;
  price: number;
}

export class MarketplacePage extends BasePage {
  readonly path = '/marketplace.html';
  readonly balance: Locator;
  readonly offers: Locator;
  readonly filterInput: Locator;
  readonly confirmationModal: ConfirmationModalComponent;
  readonly notifications: NotificationComponent;
  private readonly offerForm: Locator;

  constructor(page: Page) {
    super(page);
    this.balance = page.locator('.balance-info');
    this.offers = page.locator('#browseOffers .offer-card');
    this.filterInput = page.locator('#offersFilterInput');
    this.confirmationModal = new ConfirmationModalComponent(page);
    this.notifications = new NotificationComponent(page);
    this.offerForm = page.locator('form:has(#price)');
  }

  offerCard(text: string): Locator {
    return this.offers.filter({ hasText: text });
  }

  async readBalance(): Promise<number> {
    await this.balance.filter({ hasText: /\d\s*ROL/ }).waitFor();
    return parseRol(await this.balance.innerText());
  }

  async readPrice(offer: Locator): Promise<number> {
    return parseRol(await offer.locator('.offer-price').innerText());
  }

  async filterOffers(text: string): Promise<void> {
    await this.filterInput.fill(text);
  }

  async createOffer(offer: NewOffer): Promise<void> {
    await this.tab('Create Offer').click();
    await this.offerForm.locator('#itemType').selectOption(offer.itemType);
    await selectOptionContaining(this.offerForm.locator('#itemId'), offer.itemName);
    await this.offerForm.locator('#price').fill(String(offer.price));
    await this.offerForm.getByRole('button', { name: 'Create Offer' }).click();
  }

  async buy(offer: Locator): Promise<void> {
    await offer.getByRole('button', { name: 'Buy Now' }).click();
    await this.confirmationModal.confirm();
  }

  private tab(name: string): Locator {
    return this.page.getByRole('button', { name, exact: true });
  }
}
