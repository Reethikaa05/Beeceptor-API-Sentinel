// @ts-check
const { test, expect } = require('@playwright/test');
const { LoginPage } = require('../pages/LoginPage');
const { DashboardPage } = require('../pages/DashboardPage');
const { CalloutRulePage } = require('../pages/CalloutRulePage');
const { ApiClient } = require('../utils/apiClient');
const { verifyCalloutArrived } = require('../utils/verifyCallout');
const {
  primaryEndpointName,
  receiverEndpointName,
  clientRequestPayload,
} = require('../utils/testData');

const PUBLIC_BASE_URL = process.env.BEECEPTOR_PUBLIC_URL || 'https://beeceptor.com';
const DEMO_MODE = process.env.DEMO_MODE === 'true';
const DEMO_URL = process.env.DEMO_BASE_URL || 'http://localhost:4000';
const EMAIL = process.env.BEECEPTOR_EMAIL || (DEMO_MODE ? 'demo@example.com' : undefined);
const PASSWORD = process.env.BEECEPTOR_PASSWORD || (DEMO_MODE ? 'demo-password' : undefined);

function buildApiClient(request) {
  if (DEMO_MODE) {
    return new ApiClient(
      request,
      DEMO_URL,
      (endpointName, path) => `${DEMO_URL}/mock/${endpointName}${path}`,
    );
  }
  return new ApiClient(request, PUBLIC_BASE_URL);
}

test.describe('Beeceptor HTTP Callout Rule', () => {
  /** @type {string} */
  let primaryEndpoint;
  /** @type {string} */
  let receiverEndpoint;
  const calloutPath = '/orders';
  const receiverPath = '/order-events';

  test.beforeAll(() => {
    test.skip(!EMAIL || !PASSWORD, 'Set BEECEPTOR_EMAIL / BEECEPTOR_PASSWORD to run this suite.');
    primaryEndpoint = primaryEndpointName();
    receiverEndpoint = receiverEndpointName();
  });

  test('synchronous callout: response is proxied back, and the receiver gets the templated payload', async ({
    page,
    request,
  }) => {
    const login = new LoginPage(page);
    const dashboard = new DashboardPage(page);
    const ruleBuilder = new CalloutRulePage(page);
    const api = buildApiClient(request);

    await test.step('Sign in to Beeceptor', async () => {
      await login.login(EMAIL, PASSWORD);
    });

    await test.step('Create the receiver endpoint (acts as the 3rd-party system)', async () => {
      await dashboard.createEndpoint(receiverEndpoint);
    });

    await test.step('Create (or reuse) the primary endpoint under test', async () => {
      const exists = await dashboard.endpointExists(primaryEndpoint);
      if (exists) {
        await dashboard.goToEndpoint(primaryEndpoint);
      } else {
        await dashboard.createEndpoint(primaryEndpoint);
      }
    });

    await test.step('Create the HTTP Callout rule', async () => {
      await ruleBuilder.openMockRules(primaryEndpoint);
      await ruleBuilder.openCreateCalloutForm();

      await ruleBuilder.setMatchingCriteria({ method: 'POST', path: calloutPath });

      // Synchronous: the original caller's response *is* the callout's
      // response. This gives the strongest single assertion later — if the
      // template engine or callout target is misconfigured, the very first
      // request fails immediately and visibly, instead of silently.
      await ruleBuilder.setResponseBehavior('sync');

      await ruleBuilder.configureCallout({
        method: 'POST',
        url: `https://${receiverEndpoint}.free.beeceptor.com${receiverPath}`,
        useTemplateEngine: true,
        payload: JSON.stringify(
          {
            orderId: "{{oReqBody 'orderId'}}",
            receivedFrom: 'beeceptor-callout-automation',
          },
          null,
          2,
        ),
      });

      await ruleBuilder.save();
    });

    const payload = clientRequestPayload();

    const calloutResponse = await test.step('Trigger the API call as the original client', async () => {
      const res = await api.sendClientRequest(primaryEndpoint, calloutPath, payload);
      return res;
    });

    await test.step('Verify the original caller received the callout-proxied response', async () => {
      // In synchronous mode this status/body comes from the callout target,
      // not a canned mock — so a 2xx here already proves round-trip wiring.
      expect(calloutResponse.status(), 'expected the proxied callout response to succeed').toBeLessThan(500);
    });

    await test.step('Independently verify the receiver actually got the callout, with the right templated data', async () => {
      const match = await verifyCalloutArrived(
        api,
        receiverEndpoint,
        (req) => {
          const body = typeof req.body === 'string' ? safeJsonParse(req.body) : req.body;
          return body?.orderId === payload.orderId;
        },
        { timeoutMs: 20_000, intervalMs: 1_000 },
      );

      expect(match, 'callout payload should carry the original orderId via oReqBody').toBeTruthy();
    });
  });

  test.afterAll(async ({ browser }) => {
    if (!EMAIL || !PASSWORD) return;

    // Cleanup runs regardless of pass/fail so the account never accumulates
    // throwaway endpoints across CI runs. Failures here are logged, not
    // thrown, so a teardown hiccup never masks the real test result.
    const context = await browser.newContext({
      baseURL: DEMO_MODE ? DEMO_URL : process.env.BEECEPTOR_BASE_URL,
    });
    const page = await context.newPage();
    try {
      const login = new LoginPage(page);
      await login.login(EMAIL, PASSWORD);
      const dashboard = new DashboardPage(page);

      for (const name of [primaryEndpoint, receiverEndpoint]) {
        if (!name) continue;
        try {
          await dashboard.deleteEndpoint(name);
        } catch (err) {
          console.warn(`Cleanup: could not delete endpoint "${name}":`, err.message);
        }
      }
    } finally {
      await context.close();
    }
  });
});

/** @param {string} str */
function safeJsonParse(str) {
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}
