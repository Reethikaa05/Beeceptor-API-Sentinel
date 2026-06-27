// @ts-check
/**
 * Local stand-in for the slice of app.beeceptor.com that the Playwright
 * suite exercises: sign-in, endpoint create/delete, the "Create Proxy or
 * Callout" rule builder, and the runtime behavior of an HTTP Callout rule
 * (synchronous mode) plus request-history lookup.
 *
 * This is NOT a clone of Beeceptor and isn't trying to be — it exists so
 * `npx playwright test` has something deterministic to run against for a
 * demo recording, independent of real account/network availability. Point
 * the suite at the real https://app.beeceptor.com whenever you want to run
 * it for real (that's the actual deliverable).
 */
const express = require('express');
const cookieSession = require('cookie-session');
const path = require('path');
const { randomUUID } = require('crypto');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(
  cookieSession({
    name: 'session',
    keys: ['demo-only-not-for-production'],
    maxAge: 60 * 60 * 1000,
  }),
);
app.use('/static', express.static(path.join(__dirname, 'public')));

const DEMO_USER = {
  email: process.env.BEECEPTOR_EMAIL || 'demo@example.com',
  password: process.env.BEECEPTOR_PASSWORD || 'demo-password',
};

/** @type {Map<string, { rules: any[], history: any[] }>} */
const endpoints = new Map();

function requireAuth(req, res, next) {
  if (!req.session?.loggedIn) return res.redirect('/signin');
  next();
}

function layout(title, body) {
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${title}</title>
<style>
  body{font-family:system-ui,Arial,sans-serif;max-width:760px;margin:40px auto;color:#1a1a2e}
  input,select,textarea{display:block;width:100%;padding:8px;margin:6px 0 14px;box-sizing:border-box;font-family:inherit}
  label{font-weight:600;font-size:14px}
  button{padding:9px 16px;border:none;border-radius:6px;background:#5b4bff;color:#fff;cursor:pointer;font-size:14px}
  button.secondary{background:#888}
  nav a{margin-right:16px}
  .row{display:flex;gap:24px}
  table{width:100%;border-collapse:collapse;margin-top:12px}
  td,th{border:1px solid #ddd;padding:8px;text-align:left;font-size:14px}
  .toast{background:#e7f7ee;border:1px solid #34c272;padding:10px;border-radius:6px;margin-bottom:14px}
  .card{border:1px solid #e2e2e2;border-radius:8px;padding:20px;margin-bottom:20px}
</style></head>
<body>${body}</body></html>`;
}

// ---------- Auth ----------

app.get('/signin', (req, res) => {
  res.send(
    layout(
      'Sign in',
      `<h1>Sign in</h1>
      <form method="POST" action="/signin">
        <label for="email">Email</label>
        <input id="email" name="email" type="email" placeholder="Email" required />
        <label for="password">Password</label>
        <input id="password" name="password" type="password" placeholder="Password" required />
        <button type="submit">Sign in</button>
      </form>`,
    ),
  );
});

app.post('/signin', (req, res) => {
  const { email, password } = req.body;
  if (email === DEMO_USER.email && password === DEMO_USER.password) {
    req.session.loggedIn = true;
    return res.redirect('/dashboard');
  }
  res.status(401).send(layout('Sign in failed', '<p>Invalid credentials</p>'));
});

// ---------- Dashboard / endpoint lifecycle ----------

app.get('/', requireAuth, (req, res) => res.redirect('/dashboard'));

app.get('/dashboard', requireAuth, (req, res) => {
  const list = [...endpoints.keys()]
    .map((name) => `<li><a href="/console/${name}">${name}</a></li>`)
    .join('');
  res.send(
    layout(
      'Dashboard',
      `<nav><a href="/dashboard">Dashboard</a></nav>
      <h1>Create Endpoint</h1>
      <form method="POST" action="/api/endpoints">
        <label for="endpointName">Endpoint name</label>
        <input id="endpointName" name="name" placeholder="Endpoint name" required />
        <button type="submit">Create endpoint</button>
      </form>
      <h2>Your endpoints</h2>
      <ul>${list || '<li>(none yet)</li>'}</ul>`,
    ),
  );
});

app.post('/api/endpoints', requireAuth, (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).send('name required');
  if (!endpoints.has(name)) endpoints.set(name, { rules: [], history: [] });
  res.redirect(`/console/${name}`);
});

app.get('/api/endpoints/:name/exists', requireAuth, (req, res) => {
  res.json({ exists: endpoints.has(req.params.name) });
});

app.delete('/api/endpoints/:name', requireAuth, (req, res) => {
  endpoints.delete(req.params.name);
  res.json({ ok: true });
});

app.get('/console/:name', requireAuth, (req, res) => {
  const { name } = req.params;
  if (!endpoints.has(name)) endpoints.set(name, { rules: [], history: [] });
  res.send(
    layout(
      name,
      `<nav><a href="/dashboard">Dashboard</a> <a href="/console/${name}/rules">Mock rules</a> <a href="/console/${name}/settings">Settings</a></nav>
      <h1>${name}</h1>
      <p>Mock URL base: <code>/mock/${name}</code></p>`,
    ),
  );
});

app.get('/console/:name/settings', requireAuth, (req, res) => {
  const { name } = req.params;
  res.send(
    layout(
      'Settings',
      `<nav><a href="/dashboard">Dashboard</a> <a href="/console/${name}/rules">Mock rules</a></nav>
      <h1>${name} - Settings</h1>
      <button type="button" onclick="document.getElementById('confirmBox').style.display='block'">Delete endpoint</button>
      <div id="confirmBox" style="display:none">
        <p>Are you sure? This cannot be undone.</p>
        <form method="POST" action="/console/${name}/delete">
          <button type="submit">Confirm</button>
        </form>
      </div>`,
    ),
  );
});

app.post('/console/:name/delete', requireAuth, (req, res) => {
  endpoints.delete(req.params.name);
  res.redirect('/dashboard');
});

// ---------- Mock Rules / HTTP Callout builder ----------

app.get('/console/:name/rules', requireAuth, (req, res) => {
  const { name } = req.params;
  const ep = endpoints.get(name) || { rules: [], history: [] };
  const rows = ep.rules
    .map(
      (r, i) =>
        `<tr><td>${r.method}</td><td>${r.path}</td><td>${r.calloutUrl}</td>
        <td><button class="secondary" onclick="confirmDeleteRule(${i})">Delete</button></td></tr>`,
    )
    .join('');

  res.send(
    layout(
      'Mock rules',
      `<nav><a href="/dashboard">Dashboard</a> <a href="/console/${name}">Console</a></nav>
      <h1>Mock rules</h1>
      <button id="additionalRuleTypes" onclick="document.getElementById('menu').style.display='block'">Additional Rule Types</button>
      <div id="menu" style="display:none">
        <a href="#" role="menuitem" onclick="document.getElementById('calloutForm').style.display='block'">Create Proxy or Callout</a>
      </div>

      <div id="calloutForm" class="card" style="display:none">
        <h2>Create Rule - Proxy / Callout</h2>
        <form method="POST" action="/console/${name}/rules">
          <h3>1. Request matching criteria</h3>
          <label for="method">HTTP Method</label>
          <select id="method" name="method">
            <option>GET</option><option selected>POST</option><option>PUT</option><option>DELETE</option>
          </select>
          <label for="path">Path</label>
          <input id="path" name="path" placeholder="/orders" required />

          <h3>2. Synchronous Response Configuration</h3>
          <label><input type="radio" name="behavior" value="sync" checked /> Wait for Callout Response</label>
          <label><input type="radio" name="behavior" value="async" /> Instant Mock Response</label>

          <h3>3. Asynchronous Request Configuration (HTTP Callout)</h3>
          <label for="calloutMethod">Callout Method</label>
          <select id="calloutMethod" name="calloutMethod">
            <option>GET</option><option selected>POST</option><option>PUT</option>
          </select>
          <label for="calloutUrl">Callout URL</label>
          <input id="calloutUrl" name="calloutUrl" placeholder="https://receiver.free.beeceptor.com/order-events" required />
          <label><input type="checkbox" name="templateEngine" checked /> Enable Template Engine</label>
          <label for="calloutPayload">Callout Payload</label>
          <textarea id="calloutPayload" name="calloutPayload" rows="5" placeholder='{"orderId": "{{oReqBody &#39;orderId&#39;}}"}'></textarea>

          <button type="submit">Save rule</button>
        </form>
      </div>

      <h2>Existing rules</h2>
      <table><tr><th>Method</th><th>Path</th><th>Callout URL</th><th></th></tr>${rows}</table>

      <div id="ruleConfirm" style="display:none">
        <p>Delete this rule?</p>
        <button onclick="doDeleteRule()">Confirm</button>
      </div>
      <script>
        let pendingRuleIdx = null;
        function confirmDeleteRule(i) {
          pendingRuleIdx = i;
          document.getElementById('ruleConfirm').style.display = 'block';
        }
        function doDeleteRule() {
          fetch('/console/${name}/rules/' + pendingRuleIdx + '/delete', { method: 'POST' })
            .then(() => location.reload());
        }
      </script>`,
    ),
  );
});

app.post('/console/:name/rules', requireAuth, (req, res) => {
  const { name } = req.params;
  const ep = endpoints.get(name) || { rules: [], history: [] };
  ep.rules.push({
    method: (req.body.method || 'POST').toUpperCase(),
    path: req.body.path,
    behavior: req.body.behavior || 'sync',
    calloutMethod: (req.body.calloutMethod || 'POST').toUpperCase(),
    calloutUrl: req.body.calloutUrl,
    templateEngine: !!req.body.templateEngine,
    calloutPayload: req.body.calloutPayload || '',
  });
  endpoints.set(name, ep);
  res.send(layout('Rule created', `<p>Rule created</p><script>setTimeout(()=>location.href='/console/${name}/rules',300)</script>`));
});

app.post('/console/:name/rules/:idx/delete', requireAuth, (req, res) => {
  const { name, idx } = req.params;
  const ep = endpoints.get(name);
  if (ep) ep.rules.splice(Number(idx), 1);
  res.redirect(`/console/${name}/rules`);
});

// ---------- Runtime: mock traffic + callout execution ----------

function renderTemplate(template, ctx) {
  if (!template) return template;
  return template.replace(/\{\{\s*(oReqBody|oReqQueryParam|oResBody)\s+'([^']+)'\s*\}\}/g, (_, helper, field) => {
    if (helper === 'oReqBody') return ctx.body?.[field] ?? '';
    if (helper === 'oReqQueryParam') return ctx.query?.[field] ?? '';
    if (helper === 'oResBody') return ctx.mockResponse?.[field] ?? '';
    return '';
  });
}

app.all('/mock/:name/*', async (req, res) => {
  const { name } = req.params;
  const ep = endpoints.get(name);
  const incomingPath = '/' + req.params[0];

  if (!ep) return res.status(404).json({ error: 'unknown endpoint' });

  // Record this request in the endpoint's own history (so it can act as a
  // receiver too, and be inspected via /api/v1/console/:name/requests).
  const entry = {
    id: randomUUID(),
    method: req.method,
    path: incomingPath,
    headers: req.headers,
    body: req.body,
    query: req.query,
    receivedAt: new Date().toISOString(),
  };
  ep.history.unshift(entry);

  const rule = ep.rules.find(
    (r) => r.method === req.method && r.path === incomingPath,
  );

  if (!rule) {
    return res.status(404).json({ message: 'No matching mock rule', path: incomingPath });
  }

  const payloadTemplate = rule.templateEngine ? rule.calloutPayload : rule.calloutPayload;
  const calloutBody = renderTemplate(payloadTemplate, { body: req.body, query: req.query });

  let calloutUrl = rule.calloutUrl;
  const beeceptorMatch = calloutUrl.match(/^https?:\/\/([^.]+)\.(?:free\.)?beeceptor\.com(\/.*)?$/);
  if (beeceptorMatch) {
    const endpointName = beeceptorMatch[1];
    const restPath = beeceptorMatch[2] || '';
    calloutUrl = `http://localhost:${PORT}/mock/${endpointName}${restPath}`;
  }

  let calloutResponse;
  try {
    const r = await fetch(calloutUrl, {
      method: rule.calloutMethod,
      headers: { 'content-type': 'application/json' },
      body: ['GET', 'HEAD'].includes(rule.calloutMethod) ? undefined : calloutBody,
    });
    const text = await r.text();
    calloutResponse = { status: r.status, body: text };
  } catch (err) {
    calloutResponse = { status: 502, body: JSON.stringify({ error: 'callout failed', detail: String(err) }) };
  }

  if (rule.behavior === 'sync') {
    // Synchronous: proxy the callout's response straight back to the caller.
    res.status(calloutResponse.status);
    try {
      res.json(JSON.parse(calloutResponse.body));
    } catch {
      res.send(calloutResponse.body);
    }
  } else {
    // Asynchronous: respond instantly; callout already fired above, fire-and-forget.
    res.status(202).json({ accepted: true, message: 'processing asynchronously' });
  }
});

// ---------- Public-style history API (mirrors what apiClient.js reads) ----------

app.get('/api/v1/console/:name/requests', (req, res) => {
  const ep = endpoints.get(req.params.name);
  res.json({ items: ep ? ep.history : [] });
});

const PORT = process.env.DEMO_PORT || 4000;
app.listen(PORT, () => {
  console.log(`Beeceptor demo app listening on http://localhost:${PORT}`);
  console.log(`Sign in with: ${DEMO_USER.email} / ${DEMO_USER.password}`);
});
