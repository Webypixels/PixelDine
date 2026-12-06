const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const appPath = path.join(__dirname, '..', 'app.js');
let appSource = fs.readFileSync(appPath, 'utf8').replace(/\r\n/g, '\n');
const boot = "document.querySelector('#app').innerHTML=loadingScreen();load();\nsetInterval(async()=>{if(!state.data)return;try{await loadData();}catch(_error){}},15000);\nsetInterval(()=>{refreshServiceRequests();},2000);";
assert.ok(appSource.includes(boot), 'app boot block changed; update this smoke check');
appSource = appSource.replace(boot, '');
appSource += '\nglobalThis.__testHooks={state,render,addItem,cartAmounts,restoreCart,placeOrder,publicAppUrl,qrMatrix,fetchGuestTable};\n';

const storage = new Map();
const appNode = { innerHTML: '' };
const toastNode = { textContent: '', classList: { add() {} } };
const baseData = {
  menu: [{ id: 1, name: 'Test pasta', description: 'House sauce', category: 'Mains', price: 1000, available: 1, image_url: '', tag: '' }],
  settings: { restaurant_name: 'PixelDine', wifi_name: 'Guest', wifi_password: 'welcome', service_fee_percent: '10', tax_rate_percent: '5' },
  tables: [{ id: 'T01', label: 'Table 01', seats: 2 }],
  auth: { user: null, csrf: 'test-token', setup_required: false },
  orders: [], service_requests: [], inventory: [], staff: []
};
let submittedOrder = null;
const createdOrder = { id: 42, token: 'a'.repeat(32), table_id: 'T01', status: 'new', subtotal: 2310, item_subtotal: 2000, service_fee: 200, tax_amount: 110, eta_minutes: 20, payment_status: 'unpaid', created_at: '2026-12-06 10:00:00', updated_at: '2026-12-06 10:00:00', items: [{ id: 1, name: 'Test pasta', quantity: 2, price: 1000 }] };
function response(data, status = 200) { return { ok: status >= 200 && status < 300, status, json: async () => data }; }
async function fetchMock(input, options = {}) {
  const url = new URL(String(input), 'http://localhost/');
  const action = url.searchParams.get('action');
  if (action === 'order') {
    submittedOrder = JSON.parse(options.body);
    return response({ ok: true, order: createdOrder }, 201);
  }
  if (action === 'bootstrap') return response(baseData);
  if (action === 'table-resolve') return response({ table_id: 'T01' });
  if (action === 'table-orders') return response({ orders: submittedOrder ? [createdOrder] : [] });
  if (action === 'table-request') return response({ request: null });
  if (action === 'bill') return response({ order: createdOrder, payment: {} });
  throw new Error(`Unexpected request in smoke check: ${action}`);
}

const context = {
  URLSearchParams, URL, TextEncoder, Intl, Date, Math, Number, Object, Array, String, JSON, Set, Map, Promise,
  console, fetch: fetchMock, location: { search: '?table=T01', pathname: '/', href: 'http://localhost/?table=T01' },
  history: { pushState() {}, replaceState() {} },
  localStorage: {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { storage.set(key, String(value)); },
    removeItem(key) { storage.delete(key); }
  },
  document: {
    addEventListener() {},
    querySelector(selector) { return selector === '#app' ? appNode : selector === '#toast' ? toastNode : selector === 'meta[name="pixeldine-base-url"]' ? { content: 'https://webypixels.online/rms/' } : null; }
  },
  window: { addEventListener() {} }, setTimeout() { return 1; }, clearTimeout() {}, setInterval() {}
};
vm.runInNewContext(appSource, context, { filename: appPath });

async function run() {
  const { state, addItem, cartAmounts, restoreCart, placeOrder, publicAppUrl, qrMatrix, fetchGuestTable } = context.__testHooks;
  const qrToken = 'b'.repeat(48);
  const tableQr = publicAppUrl({ table: 'T01', qr: qrToken });
  const tamperedUrl = new URL(publicAppUrl({ table: 'T02', qr: qrToken }));
  const billQr = publicAppUrl({ bill: 'a'.repeat(32) });
  assert.equal(tableQr, 'https://webypixels.online/rms/?table=T01&qr=' + qrToken, 'table QR includes its bound token and production subfolder URL');
  assert.equal(billQr, 'https://webypixels.online/rms/?bill=' + 'a'.repeat(32), 'bill QR uses the configured production subfolder URL');
  assert.equal(qrMatrix(tableQr).length, 37, 'tokenized table QR fits the built-in QR generator');
  assert.equal(qrMatrix(billQr).length, 37, 'bill QR fits the built-in QR generator');
  assert.equal(tamperedUrl.searchParams.get('table'), 'T02', 'smoke case changes the table number');
  assert.equal((await fetchGuestTable(tamperedUrl.searchParams.get('qr'))).table_id, 'T01', 'the QR token still resolves to its original table');
  state.data = baseData;
  state.view = 'menu';
  state.guestTable = 'T01';
  state.tableToken = qrToken;
  state.guestAccess = true;

  addItem(1);
  addItem(1);
  assert.equal(state.cart[1], 2, 'dish selection increments its visible quantity');
  assert.equal(cartAmounts().total, 2310, 'cart total includes service fee and tax');
  assert.match(appNode.innerHTML, /class="dish-quantity"[\s\S]*?<output>2<\/output>/, 'menu shows the selected quantity');

  state.cart = {};
  restoreCart('T01');
  assert.equal(state.cart[1], 2, 'cart draft restores for the same table');

  await placeOrder();
  assert.deepEqual(submittedOrder.items, [{ id: 1, quantity: 2 }], 'order submits the restored quantities');
  assert.equal(submittedOrder.table_id, 'T01', 'order remains attached to its table');
  assert.equal(submittedOrder.qr, qrToken, 'order submits the bound table token');
  assert.equal(storage.has('pixeldine:cart:T01'), false, 'successful submission clears the saved draft');
  assert.match(appNode.innerHTML, /Order #0042/, 'submitted order status renders for the guest');
  assert.match(appNode.innerHTML, /Status updated at/, 'guest sees the last kitchen status update time');
  state.guestRequest = { status: 'open', request_type: 'water', created_at: '2026-12-06 10:01:00' };
  context.__testHooks.render();
  assert.match(appNode.innerHTML, /Water · sent/i, 'guest sees when a waiter request was sent');
  process.stdout.write('Guest order smoke check passed.\n');
}

run().catch(error => { console.error(error); process.exitCode = 1; });
