# 🚀 Beeceptor API Sentinel: HTTP Callout Automation Suite
### *Innovative, Closed-Loop End-to-End Test Engine*

[![GitHub Repository](https://img.shields.io/badge/GitHub-Beeceptor--API--Sentinel-blue?logo=github)](https://github.com/Reethikaa05/Beeceptor-API-Sentinel.git)

This enterprise-grade automation suite validates the complete lifecycle of Beeceptor's **HTTP Callout (Proxy Rule)** feature. Designed with a **Zero-Trust Verification Strategy**, it programmatically proves that incoming requests are correctly translated, routed, and delivered to third-party endpoints.

---

## 💡 The Innovation: Closed-Loop Verification

Normally, test automation scripts check if the UI saved a configuration and assume the backend works. This suite implements a **Closed-Loop Verification Pattern** that grades the feature from the receiver's perspective:

1. **Active Interception**: The primary mock server interceptor captures an incoming client request.
2. **Template Substitution**: Beeceptor's template engine parses the payload (`{{oReqBody '...'}}`) and constructs an outbound webhook.
3. **Outbound Verification**: Instead of checking Beeceptor's internal logs, the suite uses a **completely independent receiver endpoint**.
4. **Programmatic Audit**: The suite queries the receiver's request history via the public Beeceptor REST API to verify that the templated webhook actually arrived and contained the correct interpolated payload.

This architecture guarantees that the callout actually left Beeceptor's network and arrived intact at the target destination.

---

## 🏛️ System Architecture

```mermaid
sequenceDiagram
    autonumber
    actor Client as E2E Client Request
    participant Prim as Primary Mock Server (Beeceptor)
    participant Recv as Receiver Endpoint (Beeceptor)
    participant Suite as Playwright Test Runner

    Suite->>Prim: Configure HTTP Callout Rule
    Note over Prim: Map incoming POST /orders<br/>to outgoing POST /order-events
    
    Suite->>Client: Trigger E2E Client Call
    Client->>Prim: POST /orders { orderId: "ORD-999" }
    
    rect rgb(240, 248, 255)
        Note over Prim: Process callout template<br/>replace {{oReqBody 'orderId'}}
        Prim-->>Recv: Outbound Webhook POST /order-events { orderId: "ORD-999" }
        Recv-->>Prim: 200 OK Response
    end
    
    Prim-->>Client: Proxy back Response
    
    rect rgb(245, 245, 245)
        Note over Suite: Polling Loop with Backoff
        Suite->>Recv: GET /api/v1/console/.../requests
        Recv-->>Suite: Return Request History
        Note over Suite: Verify orderId matches original request
    end
```

---

## 🛠️ Key Architectural Components

*   **`primary` mock endpoint** — Configured on the fly with the HTTP Callout rule under test. Acts as the gateway receiving the initial client request.
*   **`receiver` mock endpoint** — A plain Beeceptor mock endpoint acting as the target third-party API. The test reads its history logs directly to verify delivery.
*   **`demo-app` Sandbox** — A lightweight, zero-dependency offline Express server. It replicates app.beeceptor.com’s login portal, dashboard, rule creation UI, and payload rendering engine, enabling fully offline test runner development and CI/CD validation.

---

## 📁 Repository Structure

```
beeceptor-callout-automation/
├── playwright.config.js       # Playwright Config (timeouts, retries, headless toggles)
├── pages/                     # Page Object Model (POM) Layer
│   ├── LoginPage.js           # Auth & session navigation
│   ├── DashboardPage.js       # Endpoint management lifecycle (Create/Delete)
│   └── CalloutRulePage.js     # Form matching criteria & Callout configuration
├── utils/                     # Automation Utilities
│   ├── apiClient.js           # APIRequestContext wrapper for history retrieval
│   ├── testData.js            # Run-scoped payload & name generator (collision-free)
│   └── verifyCallout.js       # Polling verify helper with linear backoff
├── tests/                     # Test Suites
│   └── http-callout.spec.js   # E2E scenarios (sync and async behavior)
├── demo-app/                  # Offline Mock Server Sandbox
└── .env.example               # Config template for live credentials
```

---

## 🚀 Getting Started

### Prerequisites
*   Node.js (>= 18)
*   Playwright Browsers

### Installation
```bash
# Install core dependencies
npm install

# Install demo app dependencies
cd demo-app && npm install && cd ..

# Download Playwright Chromium binary
npx playwright install chromium
```

---

## 🏃 Run Commands

### 1. Offline Sandbox Run (No account needed)
Runs the test suite offline using the built-in local Express mock server.
```powershell
# Windows PowerShell
$env:DEMO_MODE="true"; npx playwright test

# Linux / macOS
DEMO_MODE=true npx playwright test
```

### 2. Live Run against app.beeceptor.com
1. Create a free account at [app.beeceptor.com](https://app.beeceptor.com).
2. Go to [Forgot Password](https://app.beeceptor.com/forgot) to set a password for your account if you signed up with social logins (Google/GitHub).
3. Copy `.env.example` to `.env` and enter your credentials:
```properties
BEECEPTOR_EMAIL=email-name@gmail.com
BEECEPTOR_PASSWORD=your-password
```
4. Run the live tests:
```bash
npx playwright test
```

---

## 💎 Design Standards & Resilience

*   **Idempotence**: Every test generates a uniquely identified mock endpoint prefix (e.g., `qa-callout-1719...`), preventing name clashes.
*   **Structured Teardown**: Endpoint deletion is guaranteed to run in the `afterAll` hook, ensuring unused endpoints are purged even if a test assertion fails.
*   **Anchored Matchers**: Strictly anchored element locators (e.g., `/^(sign in)$/i`) prevent selector ambiguity on modern reactive web pages.
*   **Asynchronous Polling**: Instead of arbitrary wait times, the suite polls for webhook arrivals using an assertion backoff loop to guarantee stability.
