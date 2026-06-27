// @ts-check
const { expect } = require('@playwright/test');

/**
 * Polls the receiver endpoint's request history until a request matching
 * `predicate` shows up, or `timeoutMs` elapses.
 *
 * This exists because the whole point of an HTTP Callout rule is that the
 * callout can be decoupled in time from the original request (especially in
 * async mode), so a single immediate check is the wrong tool — we need to
 * wait for an eventually-consistent side effect, the same way you'd wait for
 * a message to land on a queue.
 *
 * @param {import('./apiClient').ApiClient} apiClient
 * @param {string} receiverEndpointName
 * @param {(req: any) => boolean} predicate
 * @param {{ timeoutMs?: number, intervalMs?: number }} [opts]
 */
async function verifyCalloutArrived(apiClient, receiverEndpointName, predicate, opts = {}) {
  const timeoutMs = opts.timeoutMs ?? 20_000;
  const intervalMs = opts.intervalMs ?? 1_000;
  const deadline = Date.now() + timeoutMs;

  let lastSeen = [];
  while (Date.now() < deadline) {
    lastSeen = await apiClient.getRequestHistory(receiverEndpointName);
    const match = lastSeen.find(predicate);
    if (match) return match;
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  expect(
    lastSeen,
    `No callout matching the expected predicate arrived at the receiver within ${timeoutMs}ms. ` +
      `Last seen history: ${JSON.stringify(lastSeen).slice(0, 500)}`,
  ).toContainEqual(expect.anything());

  throw new Error('Callout did not arrive within timeout');
}

module.exports = { verifyCalloutArrived };
