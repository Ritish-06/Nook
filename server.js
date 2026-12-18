const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const DATA = path.join(ROOT, 'data');
const PORT = Number(process.env.PORT) || 3000;
const PROMOTIONS = { NOOK10:{ type:'percent', value:10, label:'10% off your order' }, SAVE15:{ type:'percent', value:15, label:'15% off your order' }, LITTLE5:{ type:'fixed', value:5, label:'$5 off your order' } };
const MIME = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml' };

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}
function writeJson(file, value) {
  const target = path.join(DATA, file);
  const temp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(value, null, 2));
  fs.renameSync(temp, target);
}
function send(res, status, body) {
  res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store' });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => { data += chunk; if (data.length > 20000) reject(new Error('Request is too large')); });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { reject(new Error('Request body must be valid JSON')); } });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      if (req.method === 'GET' && url.pathname === '/api/health') return send(res, 200, { status:'ok' });
      if (req.method === 'GET' && url.pathname === '/api/products') {
        const products = readJson('products.json', []);
        const category = url.searchParams.get('category');
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const maxPrice = Number(url.searchParams.get('maxPrice')) || Infinity;
        const inStock = url.searchParams.get('inStock') === 'true';
        return send(res, 200, products.filter(p => (!category || category === 'All' || p.category === category) && (!q || `${p.name} ${p.category} ${p.description} ${p.material || ''}`.toLowerCase().includes(q)) && p.price <= maxPrice && (!inStock || p.stock > 0)));
      }
      const productMatch = url.pathname.match(/^\/api\/products\/([\w-]+)$/);
      if (req.method === 'GET' && productMatch) {
        const product = readJson('products.json', []).find(p => p.id === productMatch[1]);
        return product ? send(res, 200, product) : send(res, 404, { error:'Product not found' });
      }
      const promoMatch = url.pathname.match(/^\/api\/promotions\/([\w-]+)$/);
      if (req.method === 'GET' && promoMatch) {
        const code = promoMatch[1].toUpperCase();
        const promotion = PROMOTIONS[code];
        return promotion ? send(res, 200, { code, ...promotion }) : send(res, 404, { error:'That promo code is not available.' });
      }
      if (req.method === 'POST' && url.pathname === '/api/orders') {
        const body = await readBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) return send(res, 400, { error:'Order details are invalid.' });
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const email = typeof body.email === 'string' ? body.email.trim() : '';
        const address = typeof body.address === 'string' ? body.address.trim() : '';
        const city = typeof body.city === 'string' ? body.city.trim() : '';
        const postal = typeof body.postal === 'string' ? body.postal.trim() : '';
        if (name.length < 2 || name.length > 100) return send(res, 400, { error:'Please enter your full name.' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return send(res, 400, { error:'Please enter a valid email address.' });
        if (address.length < 5 || address.length > 200 || city.length < 2 || city.length > 100 || !/^[\w -]{3,12}$/.test(postal)) return send(res, 400, { error:'Please check your delivery address and postal code.' });
        if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) return send(res, 400, { error:'Your cart is empty or invalid.' });
        const products = readJson('products.json', []);
        const items = [];
        for (const requested of body.items) {
          if (!requested || typeof requested !== 'object' || Array.isArray(requested)) return send(res, 400, { error:'One or more cart items are invalid.' });
          const product = products.find(p => p.id === requested.id);
          const quantity = Number(requested.quantity);
          if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) return send(res, 400, { error:'One or more cart items are invalid.' });
          const existing = items.find(item => item.id === product.id);
          if (existing) existing.quantity += quantity;
          else items.push({ id:product.id, name:product.name, price:product.price, image:product.image, quantity });
        }
        if (items.some(item => item.quantity > 20)) return send(res, 400, { error:'Maximum quantity is 20 per product.' });
        for (const item of items) {
          const product = products.find(p => p.id === item.id);
          if (product.stock < item.quantity) return send(res, 409, { error:`Only ${product.stock} ${product.name} available. Please update your bag.` });
        }
        const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
        const promoCode = typeof body.promoCode === 'string' ? body.promoCode.trim().toUpperCase() : '';
        const promotion = promoCode ? PROMOTIONS[promoCode] : null;
        if (promoCode && !promotion) return send(res, 400, { error:'That promo code is not available.' });
        const discount = promotion ? Math.min(subtotal, promotion.type === 'percent' ? Math.round(subtotal * promotion.value) / 100 : promotion.value) : 0;
        const shipping = subtotal >= 100 ? 0 : 8;
        const order = { id:crypto.randomUUID(), orderNumber:`NK-${Date.now().toString().slice(-8)}`, createdAt:new Date().toISOString(), status:'Processing', customer:{ name, email, address, city, postal }, items, subtotal, discount, promoCode:promotion ? promoCode : null, shipping, total:subtotal - discount + shipping, payment:'Mock payment — no charge made' };
        const orders = readJson('orders.json', []);
        orders.unshift(order);
        for (const item of items) products.find(product => product.id === item.id).stock -= item.quantity;
        writeJson('products.json', products);
        try { writeJson('orders.json', orders); }
        catch (error) {
          for (const item of items) products.find(product => product.id === item.id).stock += item.quantity;
          writeJson('products.json', products);
          throw error;
        }
        return send(res, 201, order);
      }
      if (req.method === 'POST' && url.pathname === '/api/orders/lookup') {
        const body = await readBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) return send(res, 400, { error:'Lookup details are invalid.' });
        const orderNumber = typeof body.orderNumber === 'string' ? body.orderNumber.trim().toUpperCase() : '';
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const order = readJson('orders.json', []).find(o => o.orderNumber.toUpperCase() === orderNumber && o.customer.email.toLowerCase() === email);
        return order ? send(res, 200, order) : send(res, 404, { error:'We could not find an order matching those details.' });
      }
      const orderMatch = url.pathname.match(/^\/api\/orders\/([\w-]+)$/);
      if (req.method === 'GET' && orderMatch) {
        const order = readJson('orders.json', []).find(o => o.id === orderMatch[1]);
        return order ? send(res, 200, order) : send(res, 404, { error:'Order not found' });
      }
      return send(res, 404, { error:'API route not found' });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end('Method not allowed'); }
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') pathname = '/index.html';
    const file = path.resolve(ROOT, `.${pathname}`);
    if (!file.startsWith(ROOT + path.sep) || file === DATA || file.startsWith(DATA + path.sep) || path.basename(file).startsWith('.')) { res.writeHead(403); return res.end('Forbidden'); }
    fs.readFile(file, (error, content) => {
      if (error) { res.writeHead(404, { 'Content-Type':'text/plain; charset=utf-8' }); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type':MIME[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options':'nosniff' });
      res.end(req.method === 'HEAD' ? undefined : content);
    });
  } catch (error) {
    if (res.headersSent) return;
    if (error.message === 'Request body must be valid JSON') return send(res, 400, { error:error.message });
    if (error.message === 'Request is too large') return send(res, 413, { error:error.message });
    console.error('Request failed:', error.message);
    send(res, 500, { error:'Something went wrong on the server. Please try again.' });
  }
});

server.listen(PORT, () => console.log(`Nook is ready at http://localhost:${PORT}`));
