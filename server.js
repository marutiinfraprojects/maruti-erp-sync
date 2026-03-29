// Maruti ERP Sync Server
// Free hosting: Render.com, Railway.app, or Glitch.com
// Deploy this file — it gives you push + pull endpoints

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'erp-data.json');
const SECRET = process.env.SYNC_SECRET || 'maruti2025'; // Change this!

// Load or init data store
let store = { backup: null, savedAt: null };
if (fs.existsSync(DATA_FILE)) {
  try { store = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
  catch(e) { console.log('Could not load saved data, starting fresh'); }
}

function saveToFile() {
  try { fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2)); }
  catch(e) { console.error('Could not write data file:', e.message); }
}

function respond(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Secret'
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer((req, res) => {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Secret'
    });
    return res.end();
  }

  const url = new URL(req.url, `http://localhost:${PORT}`);
  const secret = req.headers['x-secret'] || url.searchParams.get('secret');

  // ── GET /pull → return latest backup ──────────────────────────
  if (req.method === 'GET' && url.pathname === '/pull') {
    if (secret !== SECRET) return respond(res, 401, { error: 'Unauthorized' });
    if (!store.backup) return respond(res, 404, { error: 'No backup found yet. Push first.' });
    respond(res, 200, { backup: store.backup, savedAt: store.savedAt });
    console.log(`[${new Date().toISOString()}] PULL — data sent`);
    return;
  }

  // ── POST /push → save backup ───────────────────────────────────
  if (req.method === 'POST' && (url.pathname === '/push' || url.pathname === '/')) {
    if (secret !== SECRET) return respond(res, 401, { error: 'Unauthorized' });
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 20 * 1024 * 1024) req.destroy(); });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body);
        store.backup = payload.backup || payload;
        store.savedAt = new Date().toISOString();
        saveToFile();
        respond(res, 200, { ok: true, savedAt: store.savedAt });
        console.log(`[${store.savedAt}] PUSH — data saved`);
      } catch(e) {
        respond(res, 400, { error: 'Invalid JSON: ' + e.message });
      }
    });
    return;
  }

  // ── GET / → status page ───────────────────────────────────────
  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`<!DOCTYPE html><html><head><title>Maruti ERP Sync</title>
    <style>body{font-family:monospace;background:#0d1117;color:#e6edf3;padding:40px;max-width:600px;margin:0 auto;}
    h1{color:#f0a500;}code{background:#1c2128;padding:2px 8px;border-radius:4px;}
    .ok{color:#3fb950;}.muted{color:#7d8590;}</style></head><body>
    <h1>🏗 Maruti ERP Sync Server</h1>
    <p class="ok">✓ Server is running</p>
    <p class="muted">Last backup: ${store.savedAt || 'None yet'}</p>
    <hr style="border-color:#30363d;margin:20px 0;">
    <p><strong>Push URL</strong> (Webhook in ERP Settings):</p>
    <code>POST https://YOUR-SERVER-URL/push</code>
    <p><strong>Pull URL</strong> (Pull from Cloud in ERP Settings):</p>
    <code>GET https://YOUR-SERVER-URL/pull?secret=${SECRET}</code>
    <p class="muted">Add header <code>X-Secret: ${SECRET}</code> or append <code>?secret=${SECRET}</code></p>
    </body></html>`);
    return;
  }

  respond(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`Maruti ERP Sync Server running on port ${PORT}`);
  console.log(`Push: POST http://localhost:${PORT}/push  (header: X-Secret: ${SECRET})`);
  console.log(`Pull: GET  http://localhost:${PORT}/pull?secret=${SECRET}`);
});
