// @ts-check
const { expect } = require('@playwright/test');

/**
 * Endpoint (mock server) lifecycle: create, navigate into, delete.
 * "Endpoint" here = the <name>.free.beeceptor.com mock server.
 */
class DashboardPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
  }

  /**
   * Creates a brand-new endpoint with the given subdomain name and lands on
   * its dashboard. Beeceptor's create box exists both on the logged-out
   * marketing homepage and on the logged-in app dashboard — this targets the
   * logged-in version.
   * @param {string} endpointName
   */
  async createEndpoint(endpointName) {
    await this.page.goto('/');

    const nameInput = this.page.getByPlaceholder(/endpoint name|subdomain|mock server name/i);
    await nameInput.first().fill(endpointName);

    await this.page
      .getByRole('button', { name: /create endpoint|create mock server|create/i })
      .first()
      .click();

    await expect(this.page).toHaveURL(new RegExp(endpointName), { timeout: 20_000 });
  }

  /**
   * Navigates straight to an existing endpoint's console by name — used for
   * the "reuse" path so we don't always pay the cost of provisioning a new
   * subdomain.
   * @param {string} endpointName
   */
  async goToEndpoint(endpointName) {
    await this.page.goto(`/console/${endpointName}`);
    await expect(this.page).toHaveURL(new RegExp(endpointName));
  }

  /**
   * @param {string} endpointName
   * @returns {Promise<boolean>} true if the endpoint already exists for this account
   */
  async endpointExists(endpointName) {
    await this.page.goto('/');
    const link = this.page.getByText(endpointName, { exact: false });
    return (await link.count()) > 0;
  }

  /**
   * Deletes the endpoint from its settings page. Used for cleanup so test
   * runs don't accumulate throwaway endpoints in the account.
   * @param {string} endpointName
   */
  async deleteEndpoint(endpointName) {
    await this.page.goto(`/console/${endpointName}/settings`);

    await this.page.getByRole('button', { name: /delete endpoint|delete mock server/i }).click();

    // Beeceptor confirms destructive actions with a second dialog / typed confirmation.
    const confirmInput = this.page.getByPlaceholder(/type.*confirm|endpoint name/i);
    if (await confirmInput.count()) {
      await confirmInput.first().fill(endpointName);
    }

    await this.page
      .getByRole('button', { name: /confirm|yes, delete|delete/i })
      .last()
      .click();

    await expect(this.page.getByText(endpointName)).toHaveCount(0, { timeout: 10_000 });
  }
}

module.exports = { DashboardPage };
