/* WarehousePro - frontend only. Data lives in JS objects, saved to localStorage. */
const $ = s => document.querySelector(s), KEY = 'wp_db';
const seed = () => ({
  nid: 20, moves: [],
  locations: [
    {id:1, zone:'A', aisle:'01', bin:'B1', rack:'R1', cap:200},
    {id:2, zone:'A', aisle:'02', bin:'B2', rack:'R2', cap:150},
    {id:3, zone:'B', aisle:'01', bin:'B1', rack:'R3', cap:100}],
  products: [
    {id:1, sku:'SKU-1001', name:'Laptop Stand', cat:'Accessories', price:1200, qty:45, min:10, loc:'A-01-B1'},
    {id:2, sku:'SKU-1002', name:'Wireless Mouse', cat:'Electronics', price:650, qty:8, min:15, loc:'A-02-B2'},
    {id:3, sku:'SKU-1003', name:'USB-C Cable', cat:'Electronics', price:300, qty:0, min:20, loc:'B-01-B1'},
    {id:4, sku:'SKU-1004', name:'Office Chair', cat:'Furniture', price:5400, qty:22, min:5, loc:'A-01-B1'}],
  incoming: [{id:1, pid:3, qty:50, sup:'TechSupply Co', st:'Ordered'}],
  outgoing: []
});
let db = JSON.parse(localStorage.getItem(KEY) || 'null') || seed(), editId = null, page = 'dashboard';
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
const P = id => db.products.find(p => p.id == id) || {name:'(deleted)', price:0};
const lab = l => `${l.zone}-${l.aisle}-${l.bin}`;
const inr = n => '₹' + Number(n).toLocaleString('en-IN');
const mv = (pid, type, qty, note) => db.moves.unshift({d:new Date().toLocaleString(), pid, type, qty, note});
const opts = (arr, f) => arr.map(f).join('');
const pOpts = () => opts(db.products, p => `<option value="${p.id}">${p.sku} - ${p.name}</option>`);
const val = id => $('#' + id).value.trim();
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function status(p) {
  const pend = db.incoming.some(i => i.pid == p.id && i.st == 'Ordered');
  if (p.qty <= p.min && pend) return ['On Order', 'blue'];
  if (p.qty == 0) return ['Out of Stock', 'red'];
  if (p.qty <= p.min) return ['Low Stock', 'yellow'];
  return ['In Stock', 'green'];
}
const badge = p => { const [t, c] = status(p); return `<span class="b ${c}">${t}</span>`; };
const tbl = (heads, rows) => `<div class="tw card"><table><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr>${rows.join('') || `<tr><td colspan="${heads.length}">Nothing here yet. Add your first entry above.</td></tr>`}</table></div>`;
const stat = (n, l) => `<div class="stat"><b>${n}</b><small>${l}</small></div>`;

/* ---------- Pages ---------- */
const NAV = [['dashboard','🏠','Dashboard'],['products','📦','Products'],['stock','📊','Stock'],['incoming','📥','Incoming'],['outgoing','📤','Outgoing'],['locations','📍','Locations'],['reports','📑','Reports']];
const R = {
dashboard() {
  const units = db.products.reduce((s, p) => s + p.qty, 0), cap = db.locations.reduce((s, l) => s + l.cap, 0);
  const worth = db.products.reduce((s, p) => s + p.qty * p.price, 0);
  const alerts = db.products.filter(p => p.qty <= p.min);
  return `<h2>Dashboard</h2><div class="stats">
    ${stat(db.products.length, 'Products')}${stat(units, 'Units in stock')}${stat(inr(worth), 'Inventory value')}
    ${stat(alerts.length, 'Stock alerts')}${stat(db.incoming.filter(i => i.st != 'Put-away').length, 'Incoming shipments open')}
    ${stat(db.outgoing.filter(o => o.st != 'Shipped').length, 'Outgoing shipments open')}
    ${stat(cap ? Math.round(units / cap * 100) + '%' : '0%', 'Warehouse capacity used')}</div>
    <h2>Stock by product</h2><canvas id="chart" height="120"></canvas>
    <h2>Stock alerts</h2>${tbl(['Product','Qty','Min','Status'], alerts.map(p => `<tr><td>${p.name}</td><td>${p.qty}</td><td>${p.min}</td><td>${badge(p)}</td></tr>`))}
    <h2>Recent movements</h2>${tbl(['Date','Product','Type','Qty','Note'], db.moves.slice(0, 5).map(m => `<tr><td>${m.d}</td><td>${P(m.pid).name}</td><td>${m.type}</td><td>${m.qty}</td><td>${m.note}</td></tr>`))}`;
},
products() {
  const p = db.products.find(x => x.id == editId) || {};
  return `<h2>Product Management</h2>
  <form class="card grid" onsubmit="saveProd(event)">
    <input id="sku" placeholder="SKU" required value="${p.sku || ''}">
    <input id="name" placeholder="Product name" required value="${p.name || ''}">
    <input id="cat" placeholder="Category" required value="${p.cat || ''}">
    <input id="price" type="number" min="0" placeholder="Price (₹)" required value="${p.price ?? ''}">
    <input id="qty" type="number" min="0" placeholder="Stock quantity" required value="${p.qty ?? ''}">
    <input id="min" type="number" min="0" placeholder="Low-stock level" required value="${p.min ?? ''}">
    <select id="loc">${opts(db.locations, l => `<option ${lab(l) == p.loc ? 'selected' : ''}>${lab(l)}</option>`)}</select>
    <button>${editId ? 'Update product' : 'Add product'}</button>
  </form>
  <div class="row"><input placeholder="Search by SKU, name or category" oninput="flt(this.value)"></div>
  ${tbl(['SKU','Name','Category','Price','Qty','Location','Status','Actions'], db.products.map(p => `<tr><td>${p.sku}</td><td>${p.name}</td><td>${p.cat}</td><td>${inr(p.price)}</td><td>${p.qty}</td><td>${p.loc}</td><td>${badge(p)}</td>
    <td><button class="sm alt" onclick="editId=${p.id};go('products')">Edit</button> <button class="sm del" onclick="delProd(${p.id})">Delete</button></td></tr>`))}`;
},
stock() {
  return `<h2>Stock Management</h2>
  <form class="card grid" onsubmit="adjust(event)">
    <select id="sp">${pOpts()}</select>
    <select id="st"><option value="1">Add stock</option><option value="-1">Remove stock</option></select>
    <input id="sq" type="number" min="1" placeholder="Quantity" required>
    <input id="sr" placeholder="Reason (e.g. damaged, recount)" required>
    <button>Save adjustment</button></form>
    <div class="row"><input placeholder="Search products" oninput="flt(this.value)"></div>
  ${tbl(['Product','In stock','Low-stock level','Status'], db.products.map(p => `<tr><td>${p.name}</td><td>${p.qty}</td><td>${p.min}</td><td>${badge(p)}</td></tr>`))}`;
},
incoming() {
  return `<h2>Incoming Shipments</h2>
  <form class="card grid" onsubmit="addIn(event)">
    <select id="ip">${pOpts()}</select><input id="iq" type="number" min="1" placeholder="Quantity" required>
    <input id="is" placeholder="Supplier" required><button>Create purchase order</button></form>
  ${tbl(['PO','Product','Qty','Supplier','Status','Action'], db.incoming.map(i => `<tr><td>PO-${i.id}</td><td>${P(i.pid).name}</td><td>${i.qty}</td><td>${esc(i.sup)}</td><td><span class="b blue">${i.st}</span></td>
    <td>${i.st == 'Ordered' ? `<button class="sm" onclick="stepIn(${i.id})">Receive</button>` : i.st == 'Received' ? `<button class="sm" onclick="stepIn(${i.id})">Put away</button>` : 'Done'}</td></tr>`))}`;
},
outgoing() {
  const nxt = {Pending:'Pick', Picked:'Pack', Packed:'Ship'};
  return `<h2>Outgoing Shipments</h2>
  <form class="card grid" onsubmit="addOut(event)">
    <select id="op">${pOpts()}</select><input id="oq" type="number" min="1" placeholder="Quantity" required>
    <input id="oc" placeholder="Customer" required><button>Create sales order</button></form>
  ${tbl(['SO','Product','Qty','Customer','Status','Action'], db.outgoing.map(o => `<tr><td>SO-${o.id}</td><td>${P(o.pid).name}</td><td>${o.qty}</td><td>${esc(o.cust)}</td><td><span class="b ${o.st == 'Shipped' ? 'green' : 'yellow'}">${o.st}</span></td>
    <td>${nxt[o.st] ? `<button class="sm" onclick="stepOut(${o.id})">${nxt[o.st]}</button>` : 'Done'}</td></tr>`))}`;
},
locations() {
  return `<h2>Warehouse Locations</h2>
  <form class="card grid" onsubmit="addLoc(event)">
    <input id="lz" placeholder="Zone (A)" required><input id="la" placeholder="Aisle (01)" required>
    <input id="lb" placeholder="Bin (B1)" required><input id="lr" placeholder="Rack (R1)" required>
    <input id="lc" type="number" min="1" placeholder="Capacity (units)" required><button>Add location</button></form>
  ${tbl(['Zone','Aisle','Bin','Rack','Used / Capacity','Fill','Action'], db.locations.map(l => {
    const used = db.products.filter(p => p.loc == lab(l)).reduce((s, p) => s + p.qty, 0), pc = Math.min(100, Math.round(used / l.cap * 100));
    return `<tr><td>${l.zone}</td><td>${l.aisle}</td><td>${l.bin}</td><td>${l.rack}</td><td>${used} / ${l.cap}</td><td><div class="bar"><i style="width:${pc}%"></i></div></td><td><button class="sm del" onclick="delLoc(${l.id})">Delete</button></td></tr>`; }))}`;
},
reports() {
  const tot = db.products.reduce((s, p) => s + p.qty * p.price, 0);
  return `<h2>Inventory Reports</h2><div class="row"><button onclick="exportCSV()">Export stock report (CSV)</button></div>
  <h2>Stock valuation</h2>${tbl(['SKU','Product','Qty','Unit price','Value'], db.products.map(p => `<tr><td>${p.sku}</td><td>${p.name}</td><td>${p.qty}</td><td>${inr(p.price)}</td><td>${inr(p.qty * p.price)}</td></tr>`).concat(`<tr><th colspan="4">Total value</th><th>${inr(tot)}</th></tr>`))}
  <h2>Movement history</h2>${tbl(['Date','Product','Type','Qty','Note'], db.moves.map(m => `<tr><td>${m.d}</td><td>${P(m.pid).name}</td><td>${m.type}</td><td>${m.qty}</td><td>${esc(m.note)}</td></tr>`))}`;
}};

/* ---------- Actions ---------- */
function go(p, keep) {
  if (!keep) page = p; else page = p;
  $('#view').innerHTML = R[page]();
  if (page === 'dashboard') drawChart();
  $('#title').textContent = NAV.find(n => n[0] == page)[2];
  $('#nav').innerHTML = NAV.map(n => `<a class="${n[0] == page ? 'on' : ''}" onclick="editId=null;document.body.classList.remove('open');go('${n[0]}')">${n[1]} ${n[2]}</a>`).join('');
}
function flt(q) { q = q.toLowerCase(); document.querySelectorAll('#view table tr:not(:first-child)').forEach(r => r.style.display = r.textContent.toLowerCase().includes(q) ? '' : 'none'); }
function saveProd(e) {
  e.preventDefault();
  const d = {sku:val('sku'), name:val('name'), cat:val('cat'), price:+val('price'), qty:+val('qty'), min:+val('min'), loc:val('loc')};
  if(db.products.some(x => x.sku.toLowerCase() && x.id != editld)) return alert('This SKU already exists.');
  if ([d.price, d.qty, d.min].some(n => isNaN(n) || n < 0)) return alert('Price, quantity and low-stock level must be 0 or more.');
const L = db.locations.find(l => lab(l) === d.loc);
if (L) {
  const used = db.products.filter(p => p.loc === d.loc && p.id !== editId).reduce((s, p) => s + p.qty, 0);
  if (used + d.qty > L.cap) return alert('Not enough room: ' + lab(L) + ' has capacity ' + L.cap + '.');
}
  if (editId) {
     const p = P(editId), diff = d.qty - p.qty;
     Object.assign(p,d);
     if(diff) mv(p.id,'Adjustment', diff, 'Edited in Products');
     }
  else { const p = {id:db.nid++, ...d}; db.products.push(p); if (p.qty) mv(p.id, 'Opening stock', p.qty, 'New product'); }
  editId = null; save(); go('products');
}
function delProd(id) { if (confirm('Delete this product?')) { db.products = db.products.filter(p => p.id != id); save(); go('products'); } }
function adjust(e) {
  e.preventDefault();
  const p = P(val('sp')), q = +val('sq') * +val('st');
  if (p.qty + q < 0) return alert('Not enough stock. Only ' + p.qty + ' units available.');
  p.qty += q; mv(p.id, 'Adjustment', q, val('sr')); save(); go('stock');
}
function addIn(e) { e.preventDefault(); db.incoming.push({id:db.nid++, pid:+val('ip'), qty:+val('iq'), sup:val('is'), st:'Ordered'}); save(); go('incoming'); }
function stepIn(id) {
  const i = db.incoming.find(x => x.id == id);
  if (i.st == 'Ordered') { i.st = 'Received'; P(i.pid).qty += i.qty; mv(i.pid, 'Received', i.qty, 'PO-' + i.id + ' from ' + i.sup); }
  else i.st = 'Put-away';
  save(); go('incoming');
}
function addOut(e) { e.preventDefault(); db.outgoing.push({id:db.nid++, pid:+val('op'), qty:+val('oq'), cust:val('oc'), st:'Pending'}); save(); go('outgoing'); }
function stepOut(id) {
  const o = db.outgoing.find(x => x.id == id), flow = ['Pending', 'Picked', 'Packed', 'Shipped'], p = P(o.pid);
  if (o.st == 'Packed') {
    if (p.qty < o.qty) return alert('Cannot ship: only ' + p.qty + ' units of ' + p.name + ' in stock.');
    p.qty -= o.qty; mv(o.pid, 'Shipped', -o.qty, 'SO-' + o.id + ' to ' + o.cust);
  }
  o.st = flow[flow.indexOf(o.st) + 1]; save(); go('outgoing');
}
function addLoc(e) { e.preventDefault(); db.locations.push({id:db.nid++, zone:val('lz'), aisle:val('la'), bin:val('lb'), rack:val('lr'), cap:+val('lc')}); save(); go('locations'); }
function delLoc(id) {
  if (!isAdmin()) return alert('Only admin can delete.');
  const l = db.locations.find(x => x.id == id);
  if (db.products.some(p => p.loc == lab(l))) return alert('Move the products out of this location before deleting it.');
  db.locations = db.locations.filter(x => x.id != id); save(); go('locations');
}
function exportCSV() {
  const rows = [['SKU','Name','Category','Price','Qty','Location','Status']].concat(db.products.map(p => [p.sku, p.name, p.cat, p.price, p.qty, p.loc, status(p)[0]]));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], {type:'text/csv'}));
  a.download = 'stock-report.csv'; a.click();
}

/* ---------- Login / Register ---------- */
const users = () => JSON.parse(localStorage.getItem('wp_users') || '{"admin@warehousepro.com":"admin123"}');
function enter(email) { sessionStorage.setItem('wp_user', email); $('#auth').hidden = true; $('#app').hidden = false; $('#who').textContent = email; go('dashboard'); }
function login(e) {
  e.preventDefault();
  const em = val('aEmail').toLowerCase(), u = users();
  if (u[em] && u[em] === val('aPass')) enter(em); else $('#aMsg').textContent = 'Wrong email or password. New here? Choose Create account.';
}
function register() {
  const em = val('aEmail').toLowerCase(), pw = val('aPass'), u = users();
  if (!em || pw.length < 4) return $('#aMsg').textContent = 'Enter an email and a password with at least 4 characters.';
  if (u[em]) return $('#aMsg').textContent = 'This email already has an account. Log in instead.';
  u[em] = pw; localStorage.setItem('wp_users', JSON.stringify(u)); enter(em);
}
function logout() { sessionStorage.removeItem('wp_user'); location.reload(); }
if (sessionStorage.getItem('wp_user')) enter(sessionStorage.getItem('wp_user'));
const isAdmin = () => sessionStorage.getItem('wp_user') === 'admin@warehousepro.com';
function exportMoves() {
  const rows = [['Date','Product','Type','Qty','Note']].concat(db.moves.map(m => [m.d, P(m.pid).name, m.type, m.qty, m.note]));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], {type:'text/csv'}));
  a.download = 'movement-history.csv'; a.click();
}
function drawChart() {
  const c = $('#chart'); if (!c || !window.Chart) return;
  new Chart(c, { type: 'bar', data: { labels: db.products.map(p => p.name), datasets: [{ label: 'Units in stock', data: db.products.map(p => p.qty) }] } });
}
