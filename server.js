const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const rooms = new Map();

const MIME = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 20000) req.destroy(); });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error('bad json')); } });
    req.on('error', reject);
  });
}
function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({length:5}, () => chars[crypto.randomInt(chars.length)]).join(''); } while (rooms.has(code));
  return code;
}
function publicState(room) {
  const votes = [...room.votes.values()];
  const boy = votes.filter(v => v.choice === 'boy').length;
  const girl = votes.filter(v => v.choice === 'girl').length;
  return {
    code: room.code, title: room.title, status: room.status,
    total: votes.length, boy, girl,
    voters: votes.map(v => ({ name: v.name, choice: v.choice })).slice(-80),
    // The baby's sex is never sent to any client before the reveal.
    revealedGender: room.status === 'revealed' ? room.gender : null,
  };
}
function broadcast(room) {
  const payload = `data: ${JSON.stringify(publicState(room))}\n\n`;
  for (const res of room.listeners) { try { res.write(payload); } catch {} }
}
function isAdmin(req, room) {
  const token = req.headers['x-admin-token'] || '';
  return token.length === room.adminToken.length &&
    crypto.timingSafeEqual(Buffer.from(token), Buffer.from(room.adminToken));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const parts = url.pathname.split('/').filter(Boolean);

  try {
    // ---- API ----
    if (parts[0] === 'api' && parts[1] === 'rooms' && req.method === 'POST' && parts.length === 2) {
      const { title, gender } = await readBody(req);
      if (!['boy','girl'].includes(gender)) return sendJson(res, 400, { error: 'יש לבחור בן או בת' });
      const room = {
        code: makeCode(),
        title: String(title || 'חשיפת מין היילוד').slice(0, 60),
        gender, status: 'voting',
        adminToken: crypto.randomBytes(24).toString('hex'),
        votes: new Map(), listeners: new Set(),
      };
      rooms.set(room.code, room);
      return sendJson(res, 201, { code: room.code, adminToken: room.adminToken, state: publicState(room) });
    }

    if (parts[0] === 'api' && parts[1] === 'rooms' && parts[2]) {
      const room = rooms.get(parts[2].toUpperCase());
      if (!room) return sendJson(res, 404, { error: 'החדר לא נמצא. בדקו את הקוד.' });
      const action = parts[3];

      if (action === 'state' && req.method === 'GET') return sendJson(res, 200, publicState(room));

      if (action === 'events' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type':'text/event-stream', 'Cache-Control':'no-store', Connection:'keep-alive' });
        res.write(`data: ${JSON.stringify(publicState(room))}\n\n`);
        room.listeners.add(res);
        const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 25000);
        req.on('close', () => { clearInterval(ping); room.listeners.delete(res); });
        return;
      }

      if (action === 'vote' && req.method === 'POST') {
        if (room.status !== 'voting') return sendJson(res, 409, { error: 'ההצבעה סגורה' });
        const { name, choice, voterId } = await readBody(req);
        const cleanName = String(name || '').trim().slice(0, 30);
        if (!cleanName) return sendJson(res, 400, { error: 'יש להזין שם' });
        if (!['boy','girl'].includes(choice)) return sendJson(res, 400, { error: 'יש לבחור בן או בת' });
        const id = String(voterId || crypto.randomUUID()).slice(0, 64);
        room.votes.set(id, { name: cleanName, choice, at: Date.now() });
        broadcast(room);
        return sendJson(res, 200, { ok: true, voterId: id, state: publicState(room) });
      }

      if (['reveal','close','open','reset'].includes(action) && req.method === 'POST') {
        if (!isAdmin(req, room)) return sendJson(res, 403, { error: 'אין הרשאת אדמין' });
        if (action === 'reveal') room.status = 'revealed';
        if (action === 'close' && room.status === 'voting') room.status = 'closed';
        if (action === 'open' && room.status === 'closed') room.status = 'voting';
        if (action === 'reset') { room.status = 'voting'; room.votes.clear(); }
        broadcast(room);
        return sendJson(res, 200, { ok: true, state: publicState(room) });
      }
      return sendJson(res, 404, { error: 'not found' });
    }

    // ---- Static / pages ----
    let file = null;
    if (url.pathname === '/' ) file = 'index.html';
    else if (url.pathname === '/admin') file = 'admin.html';
    else if (url.pathname === '/tv') file = 'tv.html';
    else if (/^\/[a-zA-Z0-9._-]+$/.test(url.pathname)) file = url.pathname.slice(1);
    if (!file) { res.writeHead(404); return res.end('Not found'); }
    const filePath = path.join(PUBLIC, file);
    if (!filePath.startsWith(PUBLIC) || !fs.existsSync(filePath)) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store' });
    fs.createReadStream(filePath).pipe(res);
  } catch (e) {
    sendJson(res, 500, { error: 'שגיאת שרת' });
  }
});

server.listen(PORT, () => console.log(`Baby gender reveal running on http://localhost:${PORT}`));
