/* Sabor Latino helper server (Cloudflare Worker).
   Takes online-order card payments: re-prices the cart from the menu, charges the card with Square,
   then saves the paid order into Firestore so the kitchen sees it.
   Secrets (Cloudflare → Worker → Settings → Variables and Secrets):
     SQUARE_TOKEN   Square access token (Sandbox while testing, Production for real)  [secret]
     SQUARE_ENV     "sandbox" or "production"
     SQUARE_LOCATION  LP0SXQS687XTR (production) or the sandbox location id
     FB_SA          the Firebase service-account JSON key, pasted whole                [secret]
     ALLOW_ORIGINS  comma list, e.g. https://stevenabregolol-sketch.github.io,https://saborlatinocafe.com */

/*__MENU__*/

const TZ = 'America/Denver';
const json = (o, status, cors) => new Response(JSON.stringify(o), {status: status || 200, headers: {'content-type': 'application/json', ...cors}});

export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin') || '';
    const allowed = String(env.ALLOW_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = allowed.includes(origin) ? {'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin'} : {};
    if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/') return json({ok: true, env: env.SQUARE_ENV || 'sandbox'}, 200, cors);
    if (req.method !== 'POST' || url.pathname !== '/pay') return json({error: 'not_found'}, 404, cors);
    if (!cors['access-control-allow-origin']) return json({error: 'origin_not_allowed'}, 403, cors);
    try { return json(await pay(await req.json(), env), 200, cors); }
    catch (e) { return json({error: e.code || 'failed', message: String(e.message || e).slice(0, 300)}, e.status || 400, cors); }
  }
};

function bad(msg, code = 'bad_request', status = 400) { const e = new Error(msg); e.code = code; e.status = status; return e; }

async function pay(b, env) {
  if (!b || typeof b.token !== 'string' || !b.token) throw bad('Missing card token');
  if (typeof b.key !== 'string' || !/^[\w-]{8,45}$/.test(b.key)) throw bad('Missing order key');
  const name = String(b.name || '').trim().slice(0, 40), phone = String(b.phone || '').trim().slice(0, 20);
  if (!name) throw bad('Name required');
  if (!Array.isArray(b.cart) || !b.cart.length || b.cart.length > 60) throw bad('Empty cart');
  const fb = await firebase(env);
  const cfg = await fb.get('config/main');
  if (cfg && cfg.online === false) throw bad('Online ordering is closed right now', 'closed', 409);
  const soldOut = (cfg && cfg.soldOut) || {};
  // the browser only sends ids and choices; every price comes from the menu here
  const lines = b.cart.map(l => {
    if (soldOut[l.id]) throw bad((MENU.items[l.id] || {}).name + ' is sold out', 'sold_out', 409);
    const out = MENU.priceLine({id: String(l.id), qty: l.qty, picks: l.picks || {}, note: l.note});
    return out;
  });
  const sub = lines.reduce((a, l) => a + l.total, 0);
  const rate = Number(cfg && cfg.taxRate) || MENU.defaults.taxRate;
  const tax = Math.round(sub * rate / 100);
  const tip = Math.max(0, Math.min(Math.round(Number(b.tip) || 0), Math.round(sub * 0.5)));
  const total = sub + tax + tip;
  if (total < 100 || total > 50000) throw bad('Order total must be between $1 and $500');

  const sq = (env.SQUARE_ENV || 'sandbox') === 'production' ? 'https://connect.squareup.com' : 'https://connect.squareupsandbox.com';
  const r = await fetch(sq + '/v2/payments', {method: 'POST', headers: {authorization: 'Bearer ' + env.SQUARE_TOKEN, 'content-type': 'application/json', 'square-version': '2025-01-23'},
    body: JSON.stringify({source_id: b.token, verification_token: b.verify || undefined, idempotency_key: b.key, location_id: env.SQUARE_LOCATION,
      amount_money: {amount: sub + tax, currency: 'USD'}, tip_money: tip ? {amount: tip, currency: 'USD'} : undefined,
      reference_id: b.key, note: 'Online order · ' + name, buyer_phone_number: undefined, autocomplete: true})});
  const pr = await r.json();
  if (!r.ok || !pr.payment || !['COMPLETED', 'APPROVED'].includes(pr.payment.status)) {
    const er = (pr.errors && pr.errors[0]) || {};
    throw bad(er.detail || 'The card was declined', er.code === 'CARD_DECLINED' || er.category === 'PAYMENT_METHOD_ERROR' ? 'declined' : 'square_error', 402);
  }
  const now = Date.now(), day = new Intl.DateTimeFormat('en-CA', {timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(now));
  const order = {id: b.key, num: 0, day, at: now, source: 'online', type: 'Pickup', name, phone, pickup: String(b.pickup || 'ASAP').slice(0, 20), lang: b.lang === 'es' ? 'es' : 'en',
    lines, sub, tax, tip, total, pay: 'online', status: 'new', sqPayment: pr.payment.id};
  order.num = await fb.saveWithNumber(order);
  return {ok: true, id: order.id, num: order.num, total};
}

/* ---------- Firestore over REST, signed in as the service account (bypasses the rules) ---------- */
async function firebase(env) {
  const sa = JSON.parse(env.FB_SA);
  const base = `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents`;
  const token = await saToken(sa);
  const h = {authorization: 'Bearer ' + token, 'content-type': 'application/json'};
  const call = async (u, init) => { const r = await fetch(u, {headers: h, ...init}); const j = await r.json(); if (!r.ok) throw bad('Database: ' + ((j.error && j.error.message) || r.status), 'db_error', 500); return j; };
  return {
    async get(path) { const r = await fetch(`${base}/${path}`, {headers: h}); if (r.status === 404) return null; const j = await r.json(); return fromFS({mapValue: {fields: j.fields || {}}}); },
    // claim the next order number and save the order in one transaction, retrying if two land at once
    async saveWithNumber(o) {
      for (let i = 0; i < 6; i++) {
        const {transaction} = await call(`${base}:beginTransaction`, {method: 'POST', body: '{}'});
        const r = await fetch(`${base}/nums/${o.day}?transaction=${encodeURIComponent(transaction)}`, {headers: h});
        const last = r.status === 404 ? 100 : Number((fromFS({mapValue: {fields: (await r.json()).fields || {}}}) || {}).last) || 100;
        const num = last + 1;
        const docs = `projects/${sa.project_id}/databases/(default)/documents`;
        const res = await fetch(`${base}:commit`, {method: 'POST', headers: h, body: JSON.stringify({transaction, writes: [
          {update: {name: `${docs}/nums/${o.day}`, fields: toFS({last: num, at: Date.now()}).mapValue.fields}},
          {update: {name: `${docs}/orders/${o.id}`, fields: toFS({...o, num}).mapValue.fields}, currentDocument: {exists: false}}]})});
        if (res.ok) return num;
        const j = await res.json().catch(() => ({}));
        if (j.error && /exist/i.test(j.error.message || '')) { const ex = await this.get('orders/' + o.id); if (ex) return ex.num; }
        await new Promise(s => setTimeout(s, 150 + i * 200));
      }
      throw bad('Paid, but could not save the order. Call the restaurant.', 'save_failed', 500);
    }
  };
}
function toFS(v) {
  if (v === null || v === undefined) return {nullValue: null};
  if (Array.isArray(v)) return {arrayValue: {values: v.map(toFS)}};
  if (typeof v === 'boolean') return {booleanValue: v};
  if (typeof v === 'number') return Number.isInteger(v) ? {integerValue: String(v)} : {doubleValue: v};
  if (typeof v === 'string') return {stringValue: v};
  const fields = {}; for (const [k, x] of Object.entries(v)) if (x !== undefined) fields[k] = toFS(x);
  return {mapValue: {fields}};
}
function fromFS(v) {
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFS);
  if ('mapValue' in v) { const o = {}; for (const [k, x] of Object.entries(v.mapValue.fields || {})) o[k] = fromFS(x); return o; }
  return null;
}
let cached = null;
async function saToken(sa) {
  if (cached && cached.exp > Date.now() + 60e3) return cached.token;
  const b64 = s => btoa(s).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = b64(JSON.stringify({alg: 'RS256', typ: 'JWT'})) + '.' + b64(JSON.stringify({iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600}));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned)));
  const jwt = unsigned + '.' + b64(String.fromCharCode(...sig));
  const r = await fetch('https://oauth2.googleapis.com/token', {method: 'POST', headers: {'content-type': 'application/x-www-form-urlencoded'}, body: 'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=' + jwt});
  const j = await r.json(); if (!j.access_token) throw bad('Database sign-in failed', 'db_auth', 500);
  cached = {token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000};
  return cached.token;
}
