const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
app.use(express.static(__dirname));
const io = new Server(server, { transports: Array.of('polling', 'websocket'), pingInterval: 10000, pingTimeout: 5000 });

app.get('/', (req, res) => { res.set('Cache-Control', 'no-store, no-cache, must-revalidate'); res.sendFile(__dirname + '/index.html'); });
app.get('/manifest.json', (q, r) => r.json({ id: '/', name: 'Remi Club', short_name: 'Remi Club', start_url: '/', display: 'fullscreen', orientation: 'landscape', background_color: '#8c7762', theme_color: '#18181b' }));
app.get('/sw.js', (q, r) => { r.type('application/javascript'); r.send('self.addEventListener("fetch",()=>{});'); });
app.get('/status-db', (q, r) => r.json({ status: lastDbStatus, conturi: Object.keys(users) }));

const DB = __dirname + '/db.json';
const SB_URL = process.env.SUPABASE_URL || '';
const SB_KEY = process.env.SUPABASE_KEY || '';
let users = {};
if (fs.existsSync(DB)) {
  try { users = JSON.parse(fs.readFileSync(DB, 'utf8')).users || {}; } catch (e) {}
}
const hash = (p, s) => crypto.scryptSync(p, s, 32).toString('hex');

const ADM_USER = process.env.ADMIN_USER || 'Bizonul1999';
const ADM_PASS = process.env.ADMIN_PASS || 'RemiClub#2026!';

function ensureAdmin() {
  const cur = Reflect.get(users, ADM_USER);
  const salt = (cur && cur.salt) ? cur.salt : crypto.randomBytes(16).toString('hex');
  const oldPts = (cur && cur.pts) ? cur.pts : 1000;
  Reflect.set(users, ADM_USER, { hash: hash(ADM_PASS, salt), salt, adm: true, pts: oldPts, approved: true });
}
ensureAdmin();

const sbHeaders = () => {
  const h = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  if (!SB_KEY.startsWith('sb_')) h.Authorization = 'Bearer ' + SB_KEY;
  return h;
};

let lastDbStatus = 'Neincercat';
const save = async () => {
  ensureAdmin();
  try { fs.writeFileSync(DB, JSON.stringify({ users }, null, 2)); } catch (e) {}
  if (SB_URL && SB_KEY) {
    try {
      const res = await fetch(SB_URL + '/rest/v1/kv_store', {
        method: 'POST',
        headers: { ...sbHeaders(), Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ id: 'remi_users', data: users })
      });
      lastDbStatus = res.ok ? ('OK SALVAT (' + Object.keys(users).length + ' conturi)') : ('EROARE ' + res.status + ': ' + await res.text());
    } catch (e) { lastDbStatus = 'EROARE RETEA: ' + e.message; }
  }
};

async function loadCloudUsers() {
  if (!SB_URL || !SB_KEY) { lastDbStatus = 'LIPSA CHEI SUPABASE IN RENDER'; return; }
  try {
    const r = await fetch(SB_URL + '/rest/v1/kv_store?id=eq.remi_users&select=data', { headers: sbHeaders() });
    if (!r.ok) { lastDbStatus = 'EROARE CITIRE ' + r.status + ': ' + await r.text(); return; }
    const rows = await r.json();
    if (Array.isArray(rows) && rows.at(0) && rows.at(0).data) users = rows.at(0).data;
    ensureAdmin();
    await save();
  } catch (e) { lastDbStatus = 'EROARE LOAD: ' + e.message; }
}
loadCloudUsers();

const tables = new Map();
Array.of(5, 10, 20).forEach((b, g) => {
  for (let i = 1; i <= 4; i++) {
    const id = String((g + 1) * 1000 + i);
    tables.set(id, { id, name: 'Masa ' + (g * 4 + i) + ' (' + b + '/' + b * 2 + '/' + b * 3 + ')', ps: new Array(), d: new Array(), p: new Array(), on: false, ti: 0, dr: false, st: b * 20, target: b, scores: {}, specs: new Array(), win: '', atu: null });
  }
});

function deck() {
  const cs = Array.of('red', 'blue', 'black', 'yellow'), d = new Array();
  let id = 1;
  for (let k = 0; k < 2; k++) for (const c of cs) for (let n = 1; n <= 13; n++) d.push({ id: id++, c, n });
  d.push({ id: id++, c: 'joker', n: 'J' }, { id: id++, c: 'joker', n: 'J' });
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const tmp = d.at(i); d.splice(i, 1, d.at(j)); d.splice(j, 1, tmp); }
  return d;
}

const isW = (t, atu) => t && (Boolean(t.wasAtu) ? true : t.c === 'joker' || (atu && t.c === atu.c && t.n === atu.n));

function validCuloareGroup(g, atu) {
  if (!Array.isArray(g) || g.length < 3 || g.length > 14) return false;
  const nj = g.filter(t => !isW(t, atu));
  if (!nj.length) return true;
  if (!nj.every(t => t.c === nj.at(0).c)) return false;
  for (let st = 1; st <= 14 - g.length + 1; st++) {
    let ok = true;
    for (let i = 0; i < g.length; i++) {
      const t = g.at(i);
      if (!isW(t, atu)) { const exp = (st + i === 14) ? 1 : (st + i); if (t.n !== exp) { ok = false; break; } }
    }
    if (ok) return true;
  }
  return false;
}

function isAllSameColorHand(formGroups, atu) {
  if (!formGroups.length || formGroups.reduce((s, g) => s + g.length, 0) !== 14) return false;
  if (!formGroups.every(g => g.length >= 3 && validCuloareGroup(g, atu))) return false;
  const all14 = formGroups.flat().filter(t => !isW(t, atu));
  return !all14.length || all14.every(t => t.c === all14.at(0).c);
}

function isCuloare(g, atu) {
  if (!Array.isArray(g) || g.length !== 14) return false;
  const nj = g.filter(t => !isW(t, atu));
  if (!nj.length) return true;
  if (!nj.every(t => t.c === nj.at(0).c)) return false;
  for (let i = 0; i < 14; i++) {
    const t = g.at(i);
    if (!isW(t, atu)) { const exp = i === 13 ? 1 : i + 1; if (t.n !== exp) return false; }
  }
  return true;
}

function isMozaic(g) {
  if (!Array.isArray(g) || g.length < 3 || g.length > 14) return false;
  const isJ = t => t && t.c === 'joker';
  const f4 = g.slice(0, 4).filter(t => !isJ(t)).map(t => t.c);
  const l4 = g.slice(-4).filter(t => !isJ(t)).map(t => t.c);
  if (!(f4.length <= 1 || new Set(f4).size >= 2) && !(l4.length <= 1 || new Set(l4).size >= 2)) return false;
  for (let st = 1; st <= 14 - g.length + 1; st++) {
    let ok = true;
    for (let i = 0; i < g.length; i++) {
      const t = g.at(i);
      if (!isJ(t)) { const exp = st + i === 14 ? 1 : st + i; if (t.n !== exp) { ok = false; break; } }
    }
    if (ok) return true;
  }
  return false;
}

function valid(g, atu) {
  if (!Array.isArray(g) || g.length < 3) return false;
  if (isCuloare(g, atu) || isMozaic(g)) return true;
  const nj = g.filter(t => !isW(t, atu));
  if (!nj.length) return true;
  if (nj.every(t => t.n === nj.at(0).n) && g.length <= 12) return true;
  if (nj.every(t => t.c === nj.at(0).c) && g.length <= 14) {
    const chk = arr => { const s = Array.from(arr).sort((a, b) => a - b); for (let i = 1; i < s.length; i++) if (s.at(i) === s.at(i - 1)) return false; return s.at(s.length - 1) - s.at(0) + 1 <= g.length; };
    if (chk(nj.map(t => t.n)) || chk(nj.map(t => (t.n === 1 ? 14 : t.n)))) return true;
  }
  return false;
}

function sendL(s) {
  const u = s.data.u;
  const ud = u ? Reflect.get(users, u) : null;
  if (!u || !ud) return;
  const adm = !!ud.adm;
  const tArr = Array.from(tables.values());
  s.emit('lobby', {
    u, adm, pts: ud.pts || 0, approved: ud.approved !== false,
    tables: tArr.map(t => ({ id: t.id, name: t.name, stake: t.st, target: t.target || 5, count: t.ps.length })),
    allUsers: adm ? Object.entries(users).map(([un, d]) => {
      const tb = tArr.find(t => t.ps.some(p => p.u === un));
      return { u: un, pts: d.pts || 0, approved: d.approved !== false, room: tb ? tb.name : 'Lobby' };
    }) : new Array()
  });
}

function bcastL() { io.sockets.sockets.forEach(s => { if (s.data.u) sendL(s); }); }

function realStart(r, isReDeal = false) {
  const t = tables.get(r);
  if (!t || t.ps.length < 2) return;
  if (!isReDeal) {
    const broke = t.ps.find(p => ((Reflect.get(users, p.u) || {}).pts || 0) < 1);
    if (broke) {
      t.shuffling = false; t.ps.forEach(p => p.ready = false); bc(r);
      const bs = io.sockets.sockets.get(broke.sid);
      if (bs) bs.emit('err', 'Ai nevoie de minim 1 punct pentru a începe meciul!');
      return;
    }
    const admName = Object.keys(users).find(k => Reflect.get(users, k).adm);
    let comision = 0;
    t.ps.forEach(p => { const uo = Reflect.get(users, p.u); uo.pts = (uo.pts || 0) - 1; comision++; });
    if (admName) { const ao = Reflect.get(users, admName); ao.pts = (ao.pts || 0) + comision; }
  }
  t.shuffling = false; t.d = deck(); t.atu = t.d.pop();
  t.jokerAtuDouble = Boolean((t.atu && t.atu.c === 'joker') || t.stricDouble);
  t.stricDouble = false; t.p = new Array(); t.win = ''; t.winGs = null; t.winRack = null; t.stricVote = null;
  if (!isReDeal) { t.dealer = t.dealer === undefined ? 0 : (t.dealer + 1) % t.ps.length; }
  const firstIdx = (t.dealer || 0) % t.ps.length;
  t.on = true; t.ti = firstIdx; t.dr = true; t.timeLeft = 40;
  if (!t.scores) t.scores = {};
  t.ps.forEach((p, i) => {
    if (Reflect.get(t.scores, p.u) === undefined) Reflect.set(t.scores, p.u, 0);
    p.ready = false; p.last = null; p.firstTurn = true;
    p.h = t.d.splice(0, i === firstIdx ? 15 : 14);
  });
  save(); bcastL(); bc(r);
}

function triggerShuffle(r, isReDeal) {
  const t = tables.get(r);
  if (!t || t.ps.length < 2 || t.shuffling) return;
  t.shuffling = true; t.win = ''; t.shuffleLeft = 5; bc(r);
  let left = 5;
  const iv = setInterval(() => {
    left--;
    const curT = tables.get(r);
    if (!curT || curT.ps.length < 2) { clearInterval(iv); if (curT) curT.shuffling = false; return; }
    curT.shuffleLeft = left;
    if (left <= 0) { clearInterval(iv); realStart(r, isReDeal); } else bc(r);
  }, 1000);
}

setInterval(() => {
  tables.forEach((t, r) => {
    if (!t || !t.on) return;
    if (t.stricVote) { t.stricVote.left--; if (t.stricVote.left <= 0) t.stricVote = null; bc(r); return; }
    t.timeLeft = (t.timeLeft || 40) - 1;
    if (t.timeLeft <= 0) {
      const p = t.ps.at(t.ti);
      if (p) {
        if (!t.dr && t.d.length) { p.h.push(t.d.pop()); t.dr = true; }
        if (p.h.length) { const tile = p.h.pop(); p.last = tile; t.p.push(tile); }
