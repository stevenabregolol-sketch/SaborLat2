/* Sabor Latino helper server (Cloudflare Worker).
   Takes online-order card payments: re-prices the cart from the menu, charges the card with Square,
   then saves the paid order into Firestore so the kitchen sees it.
   Secrets (Cloudflare → Worker → Settings → Variables and Secrets):
     SQUARE_TOKEN   Square access token (Sandbox while testing, Production for real)  [secret]
     SQUARE_ENV     "sandbox" or "production"
     SQUARE_LOCATION  LP0SXQS687XTR (production) or the sandbox location id
     FB_SA          the Firebase service-account JSON key, pasted whole                [secret]
     ALLOW_ORIGINS  comma list, e.g. https://stevenabregolol-sketch.github.io,https://saborlatinocafe.com
     PRINT_KEY      password the receipt printer uses for CloudPRNT (user name: sabor)       [secret] */

/*__MENU__*/
const BUILD = '__BUILD__';   // changes with every build, so GET / shows which version is live

const TZ = 'America/Denver';
const json = (o, status, cors) => new Response(JSON.stringify(o), {status: status || 200, headers: {'content-type': 'application/json', ...cors}});

export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin') || '';
    const allowed = String(env.ALLOW_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = allowed.includes(origin) ? {'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type, authorization', vary: 'origin'} : {};
    if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/') return json({ok: true, env: env.SQUARE_ENV || 'sandbox', build: BUILD}, 200, cors);
    // open this address to run the DoorDash check by hand; it only answers with counts
    if (req.method === 'GET' && url.pathname === '/doordash') {
      if (Date.now() - ddLast < 10000) return json({ok: true, wait: 'try again in 10 seconds'}, 200, cors);
      ddLast = Date.now();
      try { const r = await pullDoorDash(env), c = await (await firebase(env)).get('config/cron').catch(() => null);
        return json({ok: true, ...r, timerLastRan: c && c.at ? new Date(c.at).toISOString() : null, newest: ddShape}, 200, cors); }
      catch (e) { console.error('doordash', e); return json({ok: false, error: e.code || 'failed'}, 500, cors); }
    }
    if (req.method === 'GET' && url.pathname === '/ddstatus') {
      if (!cors['access-control-allow-origin']) return json({error: 'origin_not_allowed'}, 403, cors);
      try { return json(await ddStatus(env, url.searchParams.get('id') || ''), 200, cors); }
      catch (e) { console.error('ddstatus', e); return json({ok: false, error: String(e.message || e).slice(0, 160)}, e.status || 500, cors); }
    }
    // register card sales: has Square taken the money for this one?
    if (req.method === 'GET' && url.pathname === '/settle') {
      if (!cors['access-control-allow-origin']) return json({error: 'origin_not_allowed'}, 403, cors);
      try { return json(await settle(env, url.searchParams.get('state') || '', {txn: url.searchParams.get('txn') || '', fail: url.searchParams.get('fail') || ''}), 200, cors); }
      catch (e) { console.error('settle', e); return json({ok: false, error: e.code || 'failed'}, e.status || 500, cors); }
    }
    // Sales tab: card money after Square's fee, for signed-in staff only
    if (req.method === 'GET' && url.pathname === '/deposits') {
      if (!cors['access-control-allow-origin']) return json({error: 'origin_not_allowed'}, 403, cors);
      try { await staffOnly(req, env); return json(await deposits(env, url.searchParams.get('day') || ''), 200, {...cors, 'cache-control': 'no-store'}); }
      catch (e) { console.error('deposits', e); return json({ok: false, error: e.code || 'failed', message: String(e.message || e).slice(0, 160)}, e.status || 500, cors); }
    }
    // Star CloudPRNT: the receipt printer asks here every few seconds for tickets the POS queued
    // printer health check: when the printer last asked for tickets and how many are waiting (no ticket contents)
    if (req.method === 'GET' && url.pathname === '/cloudprnt/status') {
      try { const fb = await firebase(env); const st = (await fb.get('config/printer')) || {}; const q = await fb.oldest('printJobs', 20);
        return json({ok: true, keySet: !!env.PRINT_KEY, lastPoll: st.lastPoll ? new Date(st.lastPoll).toISOString() : null, lastAuthFail: st.lastAuthFail ? new Date(st.lastAuthFail).toISOString() : null, lastFail: st.lastFail || null, seen: st.seen || null, waiting: q.length, oldestWaitingSec: q.length ? Math.round((Date.now() - q[0].at) / 1000) : 0}, 200, cors); }
      catch (e) { return json({ok: false, error: String(e.message || e).slice(0, 200)}, 500, cors); }
    }
    // Star firmware 2.2 and up asks for this file first; 404 is Star's documented way to say "plain HTTP polling"
    if (/\/cloudprnt-setting\.json$/.test(url.pathname)) { await sawPrinter(req, env, 'setting'); return json({error: 'not_found'}, 404, {}); }
    if (/^\/cloudprnt\/+$/.test(url.pathname) || (url.pathname !== '/cloudprnt' && /star|cloudprnt/i.test(req.headers.get('user-agent') || ''))) await sawPrinter(req, env, 'other');
    if (/^\/cloudprnt\/*$/.test(url.pathname)) {
      try { return await cloudPrnt(req, url, env); }
      catch (e) { console.error('cloudprnt', e); return json({jobReady: false}, 200, {}); }
    }
    if (req.method !== 'POST' || url.pathname !== '/pay') return json({error: 'not_found'}, 404, cors);
    if (!cors['access-control-allow-origin']) return json({error: 'origin_not_allowed'}, 403, cors);
    try { return json(await pay(await req.json(), env), 200, cors); }
    catch (e) { return json({error: e.code || 'failed', message: String(e.message || e).slice(0, 300)}, e.status || 400, cors); }
  },
  // Cloudflare cron trigger, every minute (* * * * *)
  async scheduled(ev, env, ctx) { ctx.waitUntil((async () => {
    try { await (await firebase(env)).set('config/cron', {at: Date.now()}); } catch (e) { console.error('cron note', e); }   // so /doordash can show the timer is alive
    const list = await recentOrders(env);
    const r = await Promise.allSettled([pullDoorDash(env, list), settleRecent(env, list)]);
    for (const x of r) if (x.status === 'rejected') { console.error('cron', x.reason); throw x.reason; }
  })()); }
};

/* ---------- DoorDash orders, by way of Square ----------
   DoorDash is connected inside Square, so its orders are Square orders whose source is named DoorDash.
   Each run looks at what changed in the last hour. The Firestore id comes from the Square order id,
   so running it again never makes a second ticket. */
let ddLast = 0;
const DD_WINDOW = 60 * 60e3, DD_PREP = 20 * 60e3;
const sqBase = env => (env.SQUARE_ENV || 'sandbox') === 'production' ? 'https://connect.squareup.com' : 'https://connect.squareupsandbox.com';
const isDoorDash = o => /door\s*dash/i.test((o.source && o.source.name) || '');
const cents = m => (m && Number(m.amount)) || 0;
const localDay = ms => new Intl.DateTimeFormat('en-CA', {timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(ms));

async function recentOrders(env) {
  const now = Date.now();
  const r = await fetch(sqBase(env) + '/v2/orders/search', {method: 'POST', headers: {authorization: 'Bearer ' + env.SQUARE_TOKEN, 'content-type': 'application/json', 'square-version': '2025-01-23'},
    body: JSON.stringify({location_ids: [env.SQUARE_LOCATION], limit: 500, query: {
      filter: {date_time_filter: {updated_at: {start_at: new Date(now - DD_WINDOW).toISOString()}}, state_filter: {states: ['OPEN', 'COMPLETED', 'CANCELED']}},
      sort: {sort_field: 'UPDATED_AT', sort_order: 'DESC'}}})});
  const j = await r.json();
  if (!r.ok) throw bad(((j.errors && j.errors[0]) || {}).detail || 'Square order search failed', 'square_error', 502);
  return j.orders || [];
}
/* ---------- what reaches the bank (Sales tab) ----------
   Card money per day minus Square's fee and refunds, from Square's own records, plus the deposits Square sent.
   Cash and DoorDash never go through a Square deposit, so they are left out. */
async function staffOnly(req, env) {
  const t = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(t)) throw bad('Sign in first', 'sign_in', 401);
  // the database rules decide who is staff: only a signed-in staff account can read nums/
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${JSON.parse(env.FB_SA).project_id}/databases/(default)/documents/nums/${localDay(Date.now())}`, {headers: {authorization: 'Bearer ' + t}});
  if (r.status !== 200 && r.status !== 404) throw bad('Sign in first', 'sign_in', 401);
}
const dayStart = day => { for (const h of ['06', '07', '05', '08']) { const t = Date.parse(day + 'T' + h + ':00:00Z'); if (localDay(t) === day && localDay(t - 1) !== day) return t; } throw bad('Bad day', 'bad_day', 400); };
const addDay = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
async function sqAll(env, path, key, q) {
  const out = []; let cursor = '';
  for (let i = 0; i < 12; i++) {
    const r = await fetch(sqBase(env) + path + '?' + new URLSearchParams({location_id: env.SQUARE_LOCATION, limit: '100', sort_order: 'ASC', ...q, ...(cursor ? {cursor} : {})}), {headers: {authorization: 'Bearer ' + env.SQUARE_TOKEN, 'square-version': '2025-01-23'}});
    const j = await r.json(); if (!r.ok) throw bad(((j.errors && j.errors[0]) || {}).detail || 'Square did not answer', 'square_error', 502);
    out.push(...(j[key] || [])); cursor = j.cursor; if (!cursor) return out;
  }
  throw bad('Too many payments to add up', 'too_many', 502);   // never show a total that is missing some
}
async function taxedOrders(env, q) {
  const out = []; let cursor;
  for (let i = 0; i < 12; i++) {
    const r = await fetch(sqBase(env) + '/v2/orders/search', {method: 'POST', headers: sqHead(env), body: JSON.stringify({location_ids: [env.SQUARE_LOCATION], limit: 500, cursor, query: {
      filter: {date_time_filter: {closed_at: {start_at: q.begin_time, end_at: q.end_time}}, state_filter: {states: ['COMPLETED']}}, sort: {sort_field: 'CLOSED_AT', sort_order: 'ASC'}}})});
    const j = await r.json(); if (!r.ok) throw bad(((j.errors && j.errors[0]) || {}).detail || 'Square did not answer', 'square_error', 502);
    out.push(...(j.orders || []).filter(o => cents(o.total_tax_money) || o.net_amounts)); cursor = j.cursor; if (!cursor) return out;
  }
  throw bad('Too many orders to add up', 'too_many', 502);
}
async function deposits(env, day) {
  if (!/^20\d\d-\d\d-\d\d$/.test(day)) throw bad('Bad day', 'bad_day', 400);
  const first = addDay(day, -6), q = {begin_time: new Date(dayStart(first)).toISOString(), end_time: new Date(dayStart(addDay(day, 1)) - 1).toISOString()};
  const [taxed, pays, refs, outs] = await Promise.all([taxedOrders(env, q).catch(e => { console.error('square tax', e); return null; }), sqAll(env, '/v2/payments', 'payments', q), sqAll(env, '/v2/refunds', 'refunds', q), sqAll(env, '/v2/payouts', 'payouts', q).catch(e => { console.error('payouts', e); return null; })]);
  const days = {}; for (let i = 0; i < 7; i++) days[addDay(first, i)] = {n: 0, cards: 0, tips: 0, fee: 0, est: 0, refunds: 0, net: 0, tipsSq: 0, ...(taxed ? {tax: 0, taxCash: 0} : {})};
  const cashy = t => t === 'CASH' || t === 'EXTERNAL';
  for (const p of pays) {
    const d = days[localDay(Date.parse(p.created_at))]; if (!d || p.status !== 'COMPLETED' || cashy(p.source_type)) continue;
    const all = cents(p.total_money), fees = p.processing_fee || [], online = p.card_details && p.card_details.entry_method === 'ON_FILE' || /ECOMMERCE|ONLINE/.test((p.application_details && p.application_details.square_product) || '');
    d.n++; d.cards += all; d.tips += cents(p.tip_money);
    if (!/SLP:|^Online order/.test(p.note || '')) d.tipsSq += cents(p.tip_money);   // ours already carry their tip on the POS order
    if (fees.length) d.fee += fees.reduce((a, f) => a + cents(f.amount_money), 0);
    else { d.est++; d.fee += online ? Math.round(all * 0.029) + 30 : Math.round(all * 0.026) + 15; }   // Square fills in the fee a little after the sale
  }
  for (const x of refs) { const d = days[localDay(Date.parse(x.created_at))]; if (d && !/FAILED|REJECTED/.test(x.status) && !cashy(x.destination_type)) d.refunds += cents(x.amount_money); }
  for (const o of taxed || []) {
    const d = days[localDay(Date.parse(o.closed_at || o.created_at))]; if (!d || isDoorDash(o)) continue;
    d[(o.tenders || []).some(t => !cashy(t.type)) ? 'tax' : 'taxCash'] += o.net_amounts ? cents(o.net_amounts.tax_money) : cents(o.total_tax_money);
  }
  for (const d of Object.values(days)) d.net = d.cards - d.fee - d.refunds;
  return {ok: true, day, days, sent: outs && outs.filter(x => x.status !== 'FAILED').map(x => ({day: localDay(Date.parse(x.created_at)), amt: cents(x.amount_money), arrives: x.arrival_date || ''})).reverse()};
}
const ddDone = new Map();
let ddShape = null;   // what Square sent for the newest DoorDash order (times and states only, nothing about the customer)
const ddFul = o => (o.fulfillments || [])[0] || {};
const ddTimes = o => { const f = ddFul(o); return f.delivery_details || f.pickup_details || {}; };
// when the food has to be ready: when the driver comes, else the pickup time, else the delivery time
const ddDue = o => { const d = ddTimes(o); return Date.parse(d.courier_pickup_at || d.pickup_at || d.deliver_at || '') || 0; };
const SQ_STEP = ['PROPOSED', 'RESERVED', 'PREPARED', 'COMPLETED'], POS_STEP = ['new', 'cooking', 'ready', 'done'];

async function pullDoorDash(env, recent) {
  const now = Date.now(), cron = !!recent;
  const list = (recent || await recentOrders(env)).filter(isDoorDash).slice(0, 25);
  const out = {found: list.length, added: 0, canceled: 0, sent: 0, moved: 0};
  if (!list.length) return out;
  const n = list[0], f0 = ddFul(n), d0 = ddTimes(n);
  ddShape = {created: n.created_at, order: n.state, type: f0.type, state: f0.state, now: new Date(now).toISOString(), ...Object.fromEntries(Object.entries(d0).filter(([k, v]) => /(_at|duration|schedule_type|managed_delivery)$/.test(k) && typeof v !== 'object'))};
  const fb = await firebase(env);
  for (const o of list) {
    const id = 'dd-' + o.id, st = ddFul(o).state, seen = [o.state, st, ddDue(o)].join('/');
    const open = SQ_STEP.indexOf(st) >= 0 && st !== 'COMPLETED' && o.state === 'OPEN';
    // already handled like this: no database read needed. The every-minute run still looks at open orders, in case a tap on the POS never reached Square
    if (ddDone.get(id) === seen && !(cron && open)) continue;
    const have = await fb.get('orders/' + id);
    if (o.state === 'CANCELED') {
      if (have && have.status !== 'void' && have.status !== 'done') { await fb.voidOrder(id); out.canceled++; }
    } else if (!have) {
      if (now - Date.parse(o.created_at) < DD_WINDOW) { await fb.saveWithNumber(fromSquare(o, id, now)); out.added++; }
    } else {
      const r = await ddSync(env, fb, o, id, have);
      if (r.sent) out.sent++; if (r.moved) out.moved++;
    }
    ddDone.set(id, seen); if (ddDone.size > 500) ddDone.clear();
  }
  return out;
}
/* Keeps one DoorDash order at the same step on the POS and in Square.
   doc.sqState = the step Square had when we last looked. If Square moved since then, somebody tapped it there and the POS follows.
   If it did not and the POS is further along, the POS wins and Square is updated. Neither side is ever moved backwards. */
async function ddSync(env, fb, o, id, doc, direct) {
  const st = ddFul(o).state, sq = SQ_STEP.indexOf(st), our = POS_STEP.indexOf(doc.status), due = ddDue(o), p = {}, r = {ok: true};
  if (due && due !== doc.due) p.due = due;
  let now = st;
  if (sq >= 0 && our >= 0) {
    // "completed" in Square only clears a ticket that is already ready, so food can never vanish from the kitchen half made
    if (doc.sqState && st !== doc.sqState && sq > our && (sq < 3 || our === 2)) { p.status = POS_STEP[sq]; p['at_' + POS_STEP[sq]] = Date.now(); r.moved = true; }
    else if (our > sq && (direct || !(doc.sqErr && doc.sqTry >= our))) {
      try { await ddPush(env, o, our); now = SQ_STEP[our]; r.sent = true; if (doc.sqErr) p.sqErr = null; }
      catch (e) { console.error('doordash status', e); r.ok = false; r.error = String(e.message || e).slice(0, 160); p.sqErr = r.error; p.sqTry = our; }
    }
  }
  if (now && now !== doc.sqState) p.sqState = now;
  if (Object.keys(p).length) await fb.patch('orders/' + id, p);
  return r;
}
const sqHead = env => ({authorization: 'Bearer ' + env.SQUARE_TOKEN, 'content-type': 'application/json', 'square-version': '2025-01-23'});
async function sqOrder(env, id) {
  const r = await fetch(sqBase(env) + '/v2/orders/' + id, {headers: sqHead(env)}), j = await r.json();
  if (!r.ok || !j.order) throw bad(((j.errors && j.errors[0]) || {}).detail || 'Square order not found', 'square_error', 502);
  return j.order;
}
async function ddPush(env, o, step) {
  const put = async (x, to) => {
    const order = {location_id: x.location_id || env.SQUARE_LOCATION, version: x.version, fulfillments: [{uid: ddFul(x).uid, state: SQ_STEP[to]}]};
    if (to === 3 && x.state === 'OPEN') order.state = 'COMPLETED';
    const r = await fetch(sqBase(env) + '/v2/orders/' + x.id, {method: 'PUT', headers: sqHead(env), body: JSON.stringify({idempotency_key: crypto.randomUUID(), order})}), j = await r.json();
    if (!r.ok || !j.order) throw bad(((j.errors && j.errors[0]) || {}).detail || 'Square did not take the update', 'square_error', 502);
    return j.order;
  };
  try { return await put(o, step); }
  catch (first) {   // changed meanwhile, or Square wants every step in order: read it again and walk up one at a time
    let x = await sqOrder(env, o.id), at = SQ_STEP.indexOf(ddFul(x).state);
    if (at < 0) throw first;
    while (at < step) x = await put(x, ++at);
    return x;
  }
}
// the POS calls this right after somebody taps a DoorDash order. It takes no status from the caller: it reads the one staff saved
async function ddStatus(env, id) {
  if (!/^dd-[\w-]{10,80}$/.test(id)) throw bad('Bad order', 'bad_request', 400);
  const fb = await firebase(env), doc = await fb.get('orders/' + id);
  if (!doc || !doc.sqOrder) throw bad('No such order', 'not_found', 404);
  const o = await sqOrder(env, doc.sqOrder);
  if (!isDoorDash(o) || (o.location_id && o.location_id !== env.SQUARE_LOCATION)) throw bad('Not a DoorDash order', 'bad_request', 400);
  return ddSync(env, fb, o, id, doc, true);
}

/* ---------- register card sales ----------
   The register saves the sale first (status 'paying', sq: {state, amt}) and only then opens the Square app, with
   'SLP:<state>' in the note. Whether Square's answer lands in Safari, in the home screen app or nowhere, the sale is
   finished here by finding that note (or the transaction id) on Square's side. state = <order id>.<secret>.
   Doing it twice changes nothing. */
const MARK = /SLP:([a-z0-9]{8,40}\.[a-z0-9]{8,40})/;
const paidTenders = o => (o.tenders || []).filter(t => !(t.card_details && /FAILED|VOIDED/.test(t.card_details.status || '')));
async function settleRecent(env, recent) {
  const cut = Date.now() - 15 * 60e3;
  for (const o of recent.filter(x => Date.parse(x.created_at) > cut && paidTenders(x).length).slice(0, 12)) {
    const m = JSON.stringify(o).match(MARK);
    if (m) await settle(env, m[1], {order: o});
  }
}
async function settle(env, state, {txn, order, fail}) {
  if (!/^[a-z0-9]{8,40}\.[a-z0-9]{8,40}$/.test(state)) throw bad('Bad state', 'bad_state', 400);
  const fb = await firebase(env), id = state.split('.')[0], doc = await fb.get('orders/' + id);
  if (!doc || !doc.sq || doc.sq.state !== state) return {ok: true, paid: false, known: false};
  const done = d => ({ok: true, paid: true, num: d.num, tip: d.tip || 0, total: d.total, txn: d.sqTxn});
  if (doc.sqTxn && doc.sqTxn !== 'manual') return done(doc);
  let o = order || null;
  if (!o && /^[\w-]{10,64}$/.test(txn || '')) {
    const r = await fetch(sqBase(env) + '/v2/orders/' + txn, {headers: {authorization: 'Bearer ' + env.SQUARE_TOKEN, 'square-version': '2025-01-23'}});
    const x = r.ok ? (await r.json()).order : null;
    // an id from the address bar only counts if it is our sale: same note, or same amount and just now
    if (x && x.location_id === env.SQUARE_LOCATION && ((JSON.stringify(x).match(MARK) || [])[1] === state ||
      (!MARK.test(JSON.stringify(x)) && cents(x.total_money) - cents(x.total_tip_money) === doc.sq.amt && Date.parse(x.created_at) > doc.sq.at - 60e3))) o = x;
  }
  if (!o) o = (await recentOrders(env)).find(x => (JSON.stringify(x).match(MARK) || [])[1] === state) || null;
  if (!o || !paidTenders(o).length || o.state === 'CANCELED') {
    if (fail && !doc.sqTxn) await fb.patch('orders/' + id, {sqFail: String(fail).slice(0, 60)});
    return {ok: true, paid: false, known: true, num: doc.num};
  }
  const now = Date.now(), more = cents(o.total_tip_money);   // a tip added inside the Square app, on top of ours
  const p = {pay: 'card', sqTxn: o.id, tip: (doc.sq.tip || 0) + more, total: doc.sq.amt + (doc.sq.cash || 0) + more, paidAt: now, sqFail: null, ...(doc.sq.cash ? {cashPart: doc.sq.cash} : {})};   // sq.cash = the part paid in cash
  // a new sale goes to the kitchen now; an order that was already there only becomes paid
  if (!doc.sq.ord && (doc.status === 'paying' || (doc.status === 'void' && doc.sqCancel))) Object.assign(p, {...((doc.lines || []).length && doc.lines.every(l => l.gift) ? {status: 'done', at_done: now} : {status: 'cooking', at_cooking: now}), at: now, sqCancel: false});   // a gift certificate alone has nothing to cook
  // a sale canceled on the POS that turns out to be paid takes its counted items again
  if (doc.status === 'void' && p.status) await fb.takeStock(id, doc.lines || [], true).catch(e => console.error('takeStock', e));
  await fb.patch('orders/' + id, p);
  return done({...doc, ...p});
}

function fromSquare(o, id, now) {
  const f = (o.fulfillments || [])[0] || {}, d = f.delivery_details || f.pickup_details || {};
  const due = d.schedule_type === 'SCHEDULED' ? Date.parse(d.deliver_at || d.pickup_at || '') || 0 : 0;
  // an order for later starts its kitchen clock shortly before it is due, on the day it is due
  const at = due ? Math.max(now, due - DD_PREP) : now;
  const lines = (o.line_items || []).filter(l => !l.item_type || l.item_type === 'ITEM' || l.item_type === 'CUSTOM_AMOUNT').slice(0, 60).map(l => {
    const qty = Math.max(1, Math.round(Number(l.quantity) || 1));
    const v = l.variation_name && !/^(regular|default)$/i.test(l.variation_name) ? ' (' + l.variation_name + ')' : '';
    const mods = (l.modifiers || []).map(m => { const q = Math.round(Number(m.quantity) || 1); return {name: ((q > 1 ? q + '× ' : '') + (m.name || '')).slice(0, 80), price: cents(m.total_price_money)}; }).filter(m => m.name);
    const total = cents(l.gross_sales_money) || cents(l.total_money);
    return {id: 'dd', custom: true, name: ((l.name || 'Item') + v).slice(0, 80), qty, unit: Math.round(total / qty), total, mods, note: String(l.note || '').slice(0, 300), picks: {}};
  });
  // the kitchen ticket only shows notes on items, so the note for the whole order goes on the last one
  const on = [...new Set([o.note, d.note].filter(Boolean).map(x => String(x).trim()))].join(' / ').slice(0, 300), last = lines[lines.length - 1];
  if (on && last) last.note = [last.note, 'ORDER NOTE: ' + on].filter(Boolean).join(' / ');
  const total = cents(o.total_money), tax = cents(o.total_tax_money), tip = cents(o.total_tip_money);
  return {id, num: 0, day: localDay(at), at, source: 'doordash', type: 'DoorDash', name: String((d.recipient && d.recipient.display_name) || o.ticket_name || '').slice(0, 40), phone: '',
    pickup: due ? new Intl.DateTimeFormat('en-US', {timeZone: TZ, hour: 'numeric', minute: '2-digit'}).format(new Date(due)) : '',
    lines, sub: total - tax - tip, tax, tip, total, pay: 'doordash', status: 'new', sqOrder: o.id, due: ddDue(o) || null, sqState: f.state || null};
}

/* ---------- Star CloudPRNT (TSP143IV on the counter) ----------
   The POS saves each ticket as printJobs/{id} {at, png (base64), text}. The printer polls:
   POST → is a job ready?   GET ?token=id → the ticket image   DELETE ?token=id → printed, remove it. */
const JOB_MAX_AGE = 15 * 60e3;
   // a ticket nobody printed within 15 minutes is dropped, so old tickets never surprise anyone
// remember when each kind of printer request last came in (never the password), for the status page; at most every 5 minutes each
const prnAt = {};
let prnNight = 0;
async function sawPrinter(req, env, kind, more) {
  if (Date.now() - (prnAt[kind] || 0) < 5 * 60e3) return;
  prnAt[kind] = Date.now();
  try {
    const fb = await firebase(env), old = (await fb.get('config/printer')) || {};
    const u = new URL(req.url);
    await fb.set('config/printer', {...more, seen: {...(old.seen || {}), [kind]: {at: new Date().toISOString(), method: req.method, path: u.pathname.slice(0, 80), secure: u.protocol === 'https:', login: !!req.headers.get('authorization'), device: String(req.headers.get('user-agent') || '').slice(0, 80)}}});
  } catch (e) { console.error('printer seen', e); }
}
async function cloudPrnt(req, url, env) {
  const want = 'Basic ' + btoa('sabor:' + (env.PRINT_KEY || ''));
  const okAuth = !!env.PRINT_KEY && req.headers.get('authorization') === want;
  // the printer always knocks once without its login; only a wrong login is worth noting
  if (okAuth || req.headers.get('authorization')) await sawPrinter(req, env, okAuth ? 'poll' : 'refused', okAuth ? {lastPoll: Date.now()} : {lastAuthFail: Date.now()});
  if (!okAuth) return new Response('unauthorized', {status: 401, headers: {'www-authenticate': 'Basic realm="sabor"'}});
  if (req.method === 'POST') {
    // overnight, look in the database once a minute instead of every few seconds
    const hr = Number(new Intl.DateTimeFormat('en-US', {timeZone: TZ, hour: 'numeric', hourCycle: 'h23'}).format(new Date()));
    if ((hr >= 22 || hr < 6) && Date.now() - prnNight < 60e3) return json({jobReady: false});
    prnNight = Date.now();
  }
  const fb = await firebase(env);
  if (req.method === 'POST') {
    for (const job of await fb.oldest('printJobs', 3)) {
      if (Date.now() - (job.at || 0) > JOB_MAX_AGE) { await fb.del('printJobs/' + job.id); continue; }
      return json({jobReady: true, mediaTypes: [job.png ? 'image/png' : 'text/plain'], jobToken: job.id, deleteMethod: 'DELETE'});
    }
    return json({jobReady: false});
  }
  const id = String(url.searchParams.get('token') || '').replace(/[^\w-]/g, '');
  if (!id) return new Response('no token', {status: 400});
  if (req.method === 'GET') {
    const job = await fb.get('printJobs/' + id);
    if (!job) return new Response('gone', {status: 404});
    if (job.png) return new Response(Uint8Array.from(atob(job.png), c => c.charCodeAt(0)), {headers: {'content-type': 'image/png'}});
    // plain backup copy: this printer garbles accents in text, so send simple letters
    return new Response(String(job.text || '').normalize('NFD').replace(/[\u0300-\u036f¡¿]/g, '').replace(/[·•]/g, '-').replace(/[^\x00-\x7f]/g, '') + '\n\n\n', {headers: {'content-type': 'text/plain'}});
  }
  if (req.method === 'DELETE') {
    const code = String(url.searchParams.get('code') || '').trim();
    if (/^5/.test(code)) {   // the printer could not use the picture: offer the plain copy next time instead of losing the ticket
      console.error('print failed', code);
      const job = await fb.get('printJobs/' + id);
      if (job && job.png && job.text) { await fb.patch('printJobs/' + id, {png: null}); await sawPrinter(req, env, 'failed', {lastFail: code.slice(0, 60)}); return new Response('ok'); }
    }
    await fb.del('printJobs/' + id); return new Response('ok');
  }
  return new Response('method', {status: 405});
}

function bad(msg, code = 'bad_request', status = 400) { const e = new Error(msg); e.code = code; e.status = status; return e; }

function isOpenNow() {
  const d = new Date(new Date().toLocaleString('en-US', {timeZone: TZ})), h = MENU.hours[d.getDay()] || (MENU.defaults && MENU.defaults.hours || {})[d.getDay()], tm = d.getHours() + d.getMinutes() / 60;
  return !h || (tm >= h[0] - 0.05 && tm < h[1] - (MENU.cutoff || 0) / 60 + 0.05);   // a few minutes of slack for a payment already on its way
}
async function pay(b, env) {
  if (!b || typeof b.token !== 'string' || !b.token) throw bad('Missing card token');
  if (typeof b.key !== 'string' || !/^[\w-]{8,45}$/.test(b.key)) throw bad('Missing order key');
  const name = String(b.name || '').trim().slice(0, 40), phone = String(b.phone || '').trim().slice(0, 20);
  if (!name) throw bad('Name required');
  if (!Array.isArray(b.cart) || !b.cart.length || b.cart.length > 60) throw bad('Empty cart');
  const fb = await firebase(env);
  // the same attempt sent again after a dropped connection: hand back the order it already made
  const prev = await fb.get('orders/' + b.key);
  if (prev && prev.num) return {ok: true, id: b.key, num: prev.num, total: prev.total};
  const cfg = await fb.get('config/main');
  if (cfg && cfg.online === false) throw bad('Online ordering is closed right now', 'closed', 409);
  if (!isOpenNow()) throw bad('We are closed right now', 'closed', 409);
  // the same item states the POS uses: sold, sold out today, hidden online, disabled
  const gone = id => {
    const v = ((cfg && cfg.status) || {})[id] ?? (((cfg && cfg.soldOut) || {})[id] ? 'sold' : 'on');
    return v === 'sold' || v === 'web' || v === 'off' || v === 'today:' + localDay(Date.now());
  };
  // the browser only sends ids and choices; every price comes from the menu here
  const lines = b.cart.map(l => {
    if ((MENU.items[l.id] || {}).posOnly) throw bad(MENU.items[l.id].name + ' is not sold online', 'sold_out', 409);
    if (gone(l.id)) throw bad((MENU.items[l.id] || {}).name + ' is sold out', 'sold_out', 409);
    const out = MENU.priceLine({id: String(l.id), qty: l.qty, picks: l.picks || {}, note: l.note});
    return out;
  });
  const sub = lines.reduce((a, l) => a + l.total, 0);
  const rate = Number(cfg && cfg.taxRate) || MENU.defaults.taxRate;
  const tax = Math.round(sub * rate / 100);
  const tip = Math.max(0, Math.min(Math.round(Number(b.tip) || 0), Math.round(sub * 0.5)));
  const total = sub + tax + tip;
  // never charge a different amount than the customer saw (happens if this server has an older menu than the site)
  if (b.total !== undefined && b.total !== total) throw bad('Prices changed. Refresh the page and try again.', 'price', 409);
  if (total < 100 || total > 50000) throw bad('Order total must be between $1 and $500');

  // counted items (low stock) are held for this order before the card is charged, so the last one can only be sold once
  await fb.takeStock(b.key, lines);
  const sq = (env.SQUARE_ENV || 'sandbox') === 'production' ? 'https://connect.squareup.com' : 'https://connect.squareupsandbox.com';
  const r = await fetch(sq + '/v2/payments', {method: 'POST', headers: {authorization: 'Bearer ' + env.SQUARE_TOKEN, 'content-type': 'application/json', 'square-version': '2025-01-23'},
    body: JSON.stringify({source_id: b.token, verification_token: b.verify || undefined, idempotency_key: b.key, location_id: env.SQUARE_LOCATION,
      amount_money: {amount: sub + tax, currency: 'USD'}, tip_money: tip ? {amount: tip, currency: 'USD'} : undefined,
      reference_id: b.key, note: 'Online order · ' + name, buyer_phone_number: undefined, autocomplete: true})});
  const pr = await r.json();
  if (!r.ok || !pr.payment || !['COMPLETED', 'APPROVED'].includes(pr.payment.status)) {
    const er = (pr.errors && pr.errors[0]) || {};
    // a clear no from Square gives the held items back; after a server error the card may have gone through, so they stay held for the retry
    if (r.status < 500) await fb.giveStock(b.key).catch(e => console.error('giveStock', e));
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
    async set(path, p) { await call(`${base}/${path}?${Object.keys(p).map(k => 'updateMask.fieldPaths=' + k).join('&')}`, {method: 'PATCH', body: JSON.stringify({fields: toFS(p).mapValue.fields})}); },
    async del(path) { const r = await fetch(`${base}/${path}`, {method: 'DELETE', headers: h}); if (!r.ok && r.status !== 404) throw bad('Database delete ' + r.status, 'db_error', 500); },
    async oldest(col, n) {
      const j = await call(`${base}:runQuery`, {method: 'POST', body: JSON.stringify({structuredQuery: {from: [{collectionId: col}], orderBy: [{field: {fieldPath: 'at'}, direction: 'ASCENDING'}], limit: n}})});
      return j.filter(x => x.document).map(x => ({...fromFS({mapValue: {fields: x.document.fields || {}}}), id: x.document.name.split('/').pop()}));
    },
    async get(path) { const r = await fetch(`${base}/${path}`, {headers: h}); if (r.status === 404) return null; const j = await r.json(); return fromFS({mapValue: {fields: j.fields || {}}}); },
    async patch(path, p) { await call(`${base}/${path}?${Object.keys(p).map(k => 'updateMask.fieldPaths=' + k).join('&')}&currentDocument.exists=true`, {method: 'PATCH', body: JSON.stringify({fields: toFS(p).mapValue.fields})}); },
    async voidOrder(id) { await call(`${base}/orders/${id}?updateMask.fieldPaths=status&updateMask.fieldPaths=at_void&currentDocument.exists=true`, {method: 'PATCH', body: JSON.stringify({fields: toFS({status: 'void', at_void: Date.now()}).mapValue.fields})}); },
    // config/stock = {left: {itemId: n}, holds: {orderId: {at, take: {itemId: n}}}}, shared with the POS. fn changes it, or returns false to leave it alone.
    async stock(fn) {
      if (!Object.keys(((await this.get('config/stock')) || {}).left || {}).length) return;   // nothing is being counted
      for (let i = 0; i < 6; i++) {
        const {transaction} = await call(`${base}:beginTransaction`, {method: 'POST', body: '{}'});
        const j = await call(`${base}/config/stock?transaction=${encodeURIComponent(transaction)}`);
        const d = {left: {}, holds: {}, ...fromFS({mapValue: {fields: j.fields || {}}})};
        const keep = fn(d) !== false;
        const res = await fetch(`${base}:commit`, {method: 'POST', headers: h, body: JSON.stringify({transaction, writes: keep ? [
          {update: {name: `projects/${sa.project_id}/databases/(default)/documents/config/stock`, fields: toFS(d).mapValue.fields}}] : []})});
        if (res.ok || !keep) return;
        await new Promise(s => setTimeout(s, 100 + i * 150));
      }
      throw bad('Could not check what is left. Try again.', 'db_error', 500);
    },
    async takeStock(id, lines, force) {
      await this.stock(d => {
        if (d.holds[id]) return false;   // the same attempt sent again
        const take = {};
        lines.forEach(l => { if (l.id in d.left) take[l.id] = (take[l.id] || 0) + l.qty; });
        const ids = Object.keys(take); if (!ids.length) return false;
        for (const x of ids) if (d.left[x] < take[x]) {
          if (!force) throw bad(d.left[x] > 0 ? 'Only ' + d.left[x] + ' left: ' + MENU.items[x].name : MENU.items[x].name + ' is sold out', 'stock', 409);
          take[x] = Math.max(0, d.left[x]);
        }
        ids.forEach(x => { d.left[x] -= take[x]; });
        d.holds[id] = {at: Date.now(), take};
      });
    },
    async giveStock(id) {
      await this.stock(d => { const k = d.holds[id]; if (!k) return false; for (const x in k.take) if (x in d.left) d.left[x] += k.take[x]; delete d.holds[id]; });
    },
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
