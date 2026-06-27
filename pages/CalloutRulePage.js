// @ts-check
const { expect } = require('@playwright/test');

/**
 * Drives the "Mock Rules" -> "Additional Rule Types" -> "Create Proxy or
 * Callout" flow described in:
 * https://beeceptor.com/docs/proxy-rule-http-callout/
 *
 * The builder has three logical sections and this class exposes one method
 * per section so the test reads the same way the docs describe the feature:
 *   1. request matching criteria
 *   2. synchronous response configuration (sync vs async behavior)
 *   3. asynchronous request configuration (the actual callout)
 */
class CalloutRulePage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
  }

  /** @param {string} endpointName */
  async openMockRules(endpointName) {
    await this.page.goto(`/console/${endpointName}`);
    await this.page.getByRole('link', { name: /mock rules/i }).click();
  }

  async openCreateCalloutForm() {
    await this.page.getByRole('button', { name: /additional rule types/i }).click();
    await this.page.getByRole('menuitem', { name: /create proxy or callout/i }).click();
    await expect(this.page.getByText(/create rule|proxy.*callout rule/i)).toBeVisible();
  }

  /**
   * Section 1 — request matching. Mirrors a standard mock rule: method +
   * path (and optionally headers/query, omitted here to keep the matched
   * surface minimal and unambiguous for a single test request).
   * @param {{ method?: string, path: string }} matcher
   */
  async setMatchingCriteria({ method = 'POST', path }) {
    await this.page.getByLabel(/^(http )?method$/i).selectOption({ label: method });
    await this.page.getByLabel(/^(url )?path$/i).fill(path);
  }

  /**
   * Section 2 — response behavior.
   * @param {'sync' | 'async'} mode
   * @param {{ status?: number, body?: object }} [instantResponse] only used when mode === 'async'
   */
  async setResponseBehavior(mode, instantResponse) {
    if (mode === 'sync') {
      await this.page.getByLabel(/wait for callout response/i).check();
      return;
    }

    await this.page.getByLabel(/instant mock response/i).check();
    if (instantResponse?.status) {
      await this.page.getByLabel(/status code/i).fill(String(instantResponse.status));
    }
    if (instantResponse?.body) {
      await this.page
        .getByLabel(/response body|payload/i)
        .fill(JSON.stringify(instantResponse.body, null, 2));
    }
  }

  /**
   * Section 3 — the actual HTTP callout: where it goes, with what method,
   * and what payload (templated from the original request via Beeceptor's
   * `oReqBody` / `oReqQueryParam` / `oResBody` helpers).
   * @param {{ method?: string, url: string, useTemplateEngine?: boolean, payload?: string }} callout
   */
  async configureCallout({ method = 'POST', url, useTemplateEngine = true, payload }) {
    await this.page.getByLabel(/callout method|http callout method/i).selectOption({ label: method });
    await this.page.getByLabel(/callout url|webhook url|http endpoint/i).fill(url);

    if (useTemplateEngine) {
      const toggle = this.page.getByLabel(/template engine/i);
      if (!(await toggle.isChecked())) {
        await toggle.check();
      }
    }

    if (payload) {
      await this.page.getByLabel(/callout (request )?payload|callout body/i).fill(payload);
    }
  }

  async save() {
    await this.page.getByRole('button', { name: /save rule|create rule|save/i }).click();
    await expect(this.page.getByText(/rule (created|saved)/i)).toBeVisible({ timeout: 10_000 });
  }

  /**
   * Cleanup: removes the rule we created so the endpoint is left clean.
   * Matches the rule by the path we configured, since that's the most
   * stable visible identifier in the rules list.
   * @param {string} path
   */
  async deleteRuleByPath(path) {
    const row = this.page.getByRole('row', { name: new RegExp(path) });
    await row.getByRole('button', { name: /delete|remove/i }).click();
    await this.page
      .getByRole('button', { name: /confirm|yes, delete/i })
      .click();
    await expect(this.page.getByRole('row', { name: new RegExp(path) })).toHaveCount(0);
  }
}

module.exports = { CalloutRulePage };
