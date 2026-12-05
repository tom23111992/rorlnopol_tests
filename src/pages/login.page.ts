import type { Locator, Page } from '@playwright/test';
import type { UserCredentials } from '@config';
import { BasePage } from './base.page';
import { NotificationComponent } from './components/notification.component';

export class LoginPage extends BasePage {
  readonly path = '/login.html';
  readonly form: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  readonly notifications: NotificationComponent;

  constructor(page: Page) {
    super(page);
    this.form = page.getByTestId('login-form');
    this.emailInput = page.getByTestId('email-input');
    this.passwordInput = page.getByTestId('password-input');
    this.submitButton = page.getByTestId('login-submit-btn');
    this.notifications = new NotificationComponent(page);
  }

  async login(credentials: UserCredentials): Promise<void> {
    await this.emailInput.fill(credentials.email);
    await this.passwordInput.fill(credentials.password);
    await this.submitButton.click();
  }

  async openAndLoginAs(credentials: UserCredentials): Promise<void> {
    await this.open();
    await this.login(credentials);
    await this.page.waitForURL((url) => url.pathname !== this.path);
  }
}
