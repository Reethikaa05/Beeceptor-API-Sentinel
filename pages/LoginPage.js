// @ts-check
const { expect } = require('@playwright/test');

/**
 * Handles authentication into app.beeceptor.com.
 * Locators are kept role/label based first, with a couple of pragmatic
 * fallbacks because the login widget is a 3rd-party-feeling form (not all
 * fields reliably expose accessible names).
 */
class LoginPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
  }

  async open() {
    if (process.env.DEMO_MODE === 'true') {
      await this.page.goto('/signin');
    } else {
      await this.page.goto('/login');
    }
  }

  /**
   * @param {string} email
   * @param {string} password
   */
  async login(email, password) {
    await this.open();

    const emailField = this.page
      .getByLabel(/email/i)
      .or(this.page.getByPlaceholder(/email/i));
    const passwordField = this.page
      .getByLabel(/password/i)
      .or(this.page.getByPlaceholder(/password/i));

    await emailField.first().fill(email);
    await passwordField.first().fill(password);

    await this.page
      .getByRole('button', { name: /^(sign in|log in|login)$/i })
      .click();

    // Successful login lands on the dashboard / endpoint list.
    await expect(this.page).toHaveURL(/dashboard|mock-server|endpoints|console/i, {
      timeout: 20_000,
    });
  }

  async isLoggedIn() {
    return !this.page.url().includes('/signin');
  }
}

module.exports = { LoginPage };
