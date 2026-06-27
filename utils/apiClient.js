// @ts-check

/**
 * Thin helpers around Playwright's APIRequestContext for talking to:
 *  - the endpoint under test (sending the "client" request)
 *  - Beeceptor's request-history API (reading what each endpoint received)
 *
 * Keeping these out of the test body makes the spec read as
 * "send -> verify -> assert" instead of being cluttered with fetch plumbing.
 */
class ApiClient {
  /**
   * @param {import('@playwright/test').APIRequestContext} request
   * @param {string} publicBaseUrl e.g. https://beeceptor.com
   * @param {(endpointName: string, path: string) => string} [buildMockUrl]
   *   Defaults to real Beeceptor subdomains (`https://<name>.free.beeceptor.com<path>`).
   *   Pass a custom builder to target the local demo app instead, e.g.
   *   `(name, path) => \`http://localhost:4000/mock/${name}${path}\``.
   */
  constructor(request, publicBaseUrl, buildMockUrl) {
    this.request = request;
    this.publicBaseUrl = publicBaseUrl;
    this.buildMockUrl =
      buildMockUrl || ((endpointName, path) => `https://${endpointName}.free.beeceptor.com${path}`);
  }

  /**
   * Sends the "real" client request at the mock endpoint under test.
   * @param {string} endpointName
   * @param {string} path
   * @param {object} body
   */
  async sendClientRequest(endpointName, path, body) {
    const url = this.buildMockUrl(endpointName, path);
    return this.request.post(url, { data: body });
  }

  /**
   * Reads recent request history for an endpoint via Beeceptor's public
   * console API. Used to inspect the *receiver* endpoint independently of
   * the UI, so verification doesn't rely on the same system under test.
   * @param {string} endpointName
   */
  async getRequestHistory(endpointName) {
    const res = await this.request.get(
      `${this.publicBaseUrl}/api/v1/console/${endpointName}/requests`,
    );
    if (!res.ok()) return [];
    const data = await res.json().catch(() => null);
    return Array.isArray(data) ? data : data?.items ?? [];
  }
}

module.exports = { ApiClient };
