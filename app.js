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
const SB_URL = process.env.SUPABASE_URL || 'https://supabase.co';
const SB_KEY = process.env.SUPABASE_KEY || 'sb_publishable_uL4pn61wyKmbaKdWD5M4aw_70jpMZoi';
let users = {};
if (fs.existsSync(DB)) { try { users = JSON.parse(fs.readFileSync(DB, 'utf8')).users || {}; } catch (e) {} }
const hash = (p, s) => crypto.scryptSync(p, s, 32).toString('hex');

const ADM_USER = 'bizonul1999';
const ADM_EMAIL = 'dumitrudamian1999@gmail.com';
const ADM_PASS = 'Denisa1202??!!';

function ensureAdmin() {
  const cur = Reflect.get(users, ADM_USER);
  const salt = (cur && cur.salt) ? cur.salt : crypto.randomBytes(16).toString('hex');
  const oldPts = (cur && cur.pts) ? cur.pts : 1000;
  Reflect.set(users, ADM_USER, { hash: hash(ADM_PASS, salt), salt, email: ADM_EMAIL, adm: true, pts: oldPts, approved: true });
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
  if (!SB_URL || !SB_KEY) { lastDbStatus = 'LIPSA CHEI SUPABASE'; return; }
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
  const u = s.data.u, ud = u ? Reflect.get(users, u) : null;
  if (!u || !ud) return;
  const adm = !!ud.adm, tArr = Array.from(tables.values());
  s.emit('lobby', {
    u, adm, pts: ud.pts || 0, approved: ud.approved !== false,
    tables: tArr.map(t => ({ id: t.id, name: t.name, stake: t.st, target: t.target || 5, count: t.ps.length })),
    allUsers: adm ? Object.entries(users).map(([un, d]) => {
      const tb = tArr.find(t => t.ps.some(p => p.u === un));
      return { u: un, email: d.email || '', pts: d.pts || 0, approved: d.approved !== false, room: tb ? tb.name : 'Lobby' };
    }) : new Array()
  });
}

function bcastL() { io.sockets.sockets.forEach(s => { if (s.data.u) sendL(s); }); }

function realStart(r, isReDeal = false) {
  const t = tables.get(r);
  if (!t || t.ps.length < 2) return;
  if (!isReDeal) {
    const broke = t.ps.find(p => ((Reflect.get(users, p.u) || {}).pts || 0) < 1);
    if (broke) { t.shuffling = false; t.ps.forEach(p => p.ready = false); bc(r); const bs = io.sockets.sockets.get(broke.sid); if (bs) bs.emit('err', 'Ai nevoie de minim 1 punct!'); return; }
    const admName = Object.keys(users).find(k => Reflect.get(users, k).adm);
    let comision = 0;
    t.ps.forEach(p => { const uo = Reflect.get(users, p.u); uo.pts = (uo.pts || 0) - 1; comision++; });
    if (admName) { const ao = Reflect.get(users, admName); ao.pts = (ao.pts || 0) + comision; }
  }
  t.shuffling = false; t.d = deck(); t.atu = t.d.pop();
  t.jokerAtuDouble = Boolean((t.atu && t.atu.c === 'joker') || t.stricDouble);
  t.stricDouble = false; t.p = new Array(); t.win = ''; t.winGs = null; t.winRack = null; t.stricVote = null;
  if (!isReDeal) t.dealer = t.dealer === undefined ? 0 : (t.dealer + 1) % t.ps.length;
  const firstIdx = (t.dealer || 0) % t.ps.length;
  t.on = true; t.ti = firstIdx; t.dr = true; t.timeLeft = 40;
  if (!t.scores) t.scores = {};
  t.ps.forEach((p, i) => { if (Reflect.get(t.scores, p.u) === undefined) Reflect.set(t.scores, p.u, 0); p.ready = false; p.last = null; p.firstTurn = true; p.h = t.d.splice(0, i === firstIdx ? 15 : 14); });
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
      if (p) { if (!t.dr && t.d.length) { p.h.push(t.d.pop()); t.dr = true; } if (p.h.length) { const tile = p.h.pop(); p.last = tile; t.p.push(tile); } p.firstTurn = false; t.dr = false; t.ti = (t.ti + 1) % t.ps.length; t.timeLeft = 40; }
    }
    bc(r);
  });
}, 1000);

function bc(r) {
  const t = tables.get(r);
  if (!t) return;
  const rCnt = t.ps.filter(x => x.ready).length, curP = t.ps.at(t.ti);
  const base = {
    ps: t.ps.map(x => ({ n: x.u, c: x.h.length, pts: (Reflect.get(users, x.u) || {}).pts || 0, last: x.last || null, ready: !!x.ready })),
    dc: t.d.length, target: t.target || 5, scores: t.scores || {},
    on: t.on, isDouble: !!t.jokerAtuDouble, stricVote: t.stricVote,
    shuffling: !!t.shuffling, shuffleLeft: t.shuffleLeft || 0,
    readyCount: rCnt, timeLeft: t.timeLeft || 40, win: t.win, winRack: t.winRack || null, winGs: t.winGs || null, dr: t.dr,
    cur: curP ? curP.u : '', top: t.p.length ? t.p.at(t.p.length - 1) : null, atu: t.atu || null
  };
  t.ps.forEach((p, i) => { const s = io.sockets.sockets.get(p.sid); if (s) s.emit('gs', { ...base, turn: t.on && t.ti === i, myReady: !!p.ready, spec: false, h: p.h }); });
  (t.specs || new Array()).forEach(sp => { const s = io.sockets.sockets.get(sp.sid); if (s) s.emit('gs', { ...base, turn: false, myReady: false, spec: true, h: new Array() }); });
}
io.on('connection', s => {
  s.on('googleAuth', ({ email, name }) => {
    const em = (email || '').trim().toLowerCase();
    if (!em) return s.emit('err', 'Nu s-a putut citi contul Google!');
    if (em === ADM_EMAIL) { s.data.u = ADM_USER; ensureAdmin(); save(); bcastL(); sendL(s); return; }
    let found = Object.keys(users).find(k => (Reflect.get(users, k).email || '').toLowerCase() === em);
    if (!found) {
      let base = (name || em.split('@').at(0)).replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 16) || 'Jucator';
      found = base; let idx = 2;
      while (Reflect.get(users, found)) { found = base + idx++; }
      const salt = crypto.randomBytes(16).toString('hex');
      Reflect.set(users, found, { hash: hash(crypto.randomBytes(16).toString('hex'), salt), salt, email: em, adm: false, pts: 0, approved: false });
      save(); bcastL();
    }
    s.data.u = found; sendL(s);
  });
  s.on('auth', ({ u, p, mode }) => {
    if (!u || !p || u.length < 3 || p.length < 4) return s.emit('err', 'Nume min 3, parolă min 4!');
    if (mode === 'register') {
      if (Reflect.get(users, u)) return s.emit('err', 'Acest nume este deja folosit!');
      const salt = crypto.randomBytes(16).toString('hex');
      const adm = !Object.keys(users).length;
      Reflect.set(users, u, { hash: hash(p, salt), salt, adm, pts: 0, approved: adm });
      save(); bcastL();
    } else {
      const fk = Object.keys(users).find(k => k.toLowerCase() === u.toLowerCase() || (Reflect.get(users, k).email || '').toLowerCase() === u.toLowerCase());
      const ud = fk ? Reflect.get(users, fk) : null;
      if (!ud) return s.emit('err', 'Cont inexistent!');
      if (hash(p, ud.salt) !== ud.hash) return s.emit('err', 'Parolă greșită!');
      u = fk;
    }
    s.data.u = u; sendL(s);
  });
  s.on('getLobby', () => sendL(s));
  s.on('approveUser', ({ tu, pts }) => { const u = s.data.u, ud = u ? Reflect.get(users, u) : null, td = Reflect.get(users, tu); if (!ud || !ud.adm || !td) return; td.approved = true; td.pts = Math.max(0, (td.pts || 0) + (+pts || 0)); save(); bcastL(); });
  s.on('adjPts', ({ tu, delta }) => { const u = s.data.u, ud = u ? Reflect.get(users, u) : null, td = Reflect.get(users, tu); if (!ud || !ud.adm || !td) return; td.pts = Math.max(0, (td.pts || 0) + delta); save(); bcastL(); });
  s.on('joinTable', r => {
    const u = s.data.u, ud = u ? Reflect.get(users, u) : null, t = tables.get(r);
    if (!ud || !t) return s.emit('err', 'Masă inexistentă!');
    if (!ud.adm && ud.approved === false) return s.emit('err', 'Contul așteaptă aprobarea Adminului!');
    if (ud.adm) { t.specs = (t.specs || new Array()).filter(x => x.u !== u); t.specs.push({ sid: s.id, u }); bcastL(); bc(r); return; }
    const ex = t.ps.find(x => x.u === u);
    if (ex) ex.sid = s.id;
    else { if (t.on || t.ps.length >= 4) return s.emit('err', 'Masa este plină!'); if ((ud.pts || 0) < 1) return s.emit('err', 'Ai nevoie de minim 1 punct!'); t.ps.push({ sid: s.id, u, h: new Array(), last: null, ready: false }); }
    bcastL(); bc(r);
  });
  s.on('leave', r => { const t = tables.get(r), u = s.data.u, ud = u ? Reflect.get(users, u) : null; if (!t || !u) return; if (ud && ud.adm) { t.specs = (t.specs || new Array()).filter(x => x.u !== u); bc(r); return; } t.ps = t.ps.filter(x => x.u !== u); if (t.ps.length < 2) t.on = false; bcastL(); bc(r); });
  s.on('ready', r => { const t = tables.get(r), u = s.data.u; if (!t || t.on || t.shuffling) return; const p = t.ps.find(x => x.u === u); if (!p) return; p.ready = !p.ready; bc(r); if (t.ps.length >= 2 && t.ps.every(x => x.ready)) triggerShuffle(r, false); });
  s.on('startStric', r => { const t = tables.get(r), u = s.data.u; if (!t || !t.on || t.stricVote || !t.ps.some(x => x.u === u)) return; t.stricVote = { by: u, yes: Array.of(u), left: 30 }; bc(r); });
  s.on('ansStric', ({ room, ans }) => { const t = tables.get(room), u = s.data.u; if (!t || !t.on || !t.stricVote || !t.ps.some(x => x.u === u)) return; if (!ans) { t.stricVote = null; bc(room); return; } if (!t.stricVote.yes.includes(u)) t.stricVote.yes.push(u); if (t.stricVote.yes.length >= t.ps.length) { t.on = false; t.stricVote = null; t.stricDouble = true; triggerShuffle(room, true); } else bc(room); });
  s.on('drawAtu', r => {
    const t = tables.get(r); if (!t || !t.on || !t.atu) return; const p = t.ps.at(t.ti); if (!p || p.sid !== s.id || t.dr || p.h.length !== 14) return;
    const a = t.atu, all = Array.from(p.h).concat(a), jks = all.filter(x => isW(x, t.atu)).length, nonJ = all.filter(x => !isW(x, t.atu));
    let canCul = false; Array.of('red', 'blue', 'black', 'yellow').forEach(col => { if (nonJ.filter(x => x.c === col).length + jks >= 14) canCul = true; });
    const pm = new Map(); nonJ.forEach(x => { const k = x.c + '_' + x.n; pm.set(k, (pm.get(k) || 0) + 1); }); let pairs = 0; pm.forEach(v => pairs += Math.floor(v / 2));
    const canDub = p.h.some(x => x.c === a.c && x.n === a.n) && (pairs + jks) >= 7;
    const nm = new Map(); nonJ.forEach(x => nm.set(x.n, (nm.get(x.n) || 0) + 1)); let car = 0, jl = jks, has8 = false; nm.forEach(v => { if (v + jks >= 8) has8 = true; if (v >= 4) car++; else if (v + jl >= 4) { jl -= (4 - v); car++; } });
    if (!canCul && !canDub && !(has8 || car >= 3)) return s.emit('err', 'Poți lua Atu-ul DOAR dacă închizi 100% acum!');
    t.atu.wasAtu = true; p.h.push(t.atu); t.atu = null; t.dr = true; bc(r);
  });
  s.on('drawD', r => { const t = tables.get(r); if (!t || !t.on) return; const p = t.ps.at(t.ti); if (p && p.sid === s.id && !t.dr && t.d.length) { p.h.push(t.d.pop()); t.dr = true; bc(r); } });
  s.on('drawP', r => { const t = tables.get(r); if (!t || !t.on) return; const p = t.ps.at(t.ti); if (p && p.sid === s.id && !t.dr && t.p.length) { p.h.push(t.p.pop()); t.dr = true; bc(r); } });
  s.on('disc', ({ room, tid }) => { const t = tables.get(room); if (!t || !t.on) return; const p = t.ps.at(t.ti); if (!p || p.sid !== s.id || !t.dr) return; const i = p.h.findIndex(x => x.id === tid); if (i !== -1) { const tile = p.h.splice(i, 1).at(0); p.last = tile; t.p.push(tile); p.firstTurn = false; t.dr = false; t.ti = (t.ti + 1) % t.ps.length; t.timeLeft = 40; bc(room); } });
  s.on('close', ({ room, gs, rack }) => {
    const t = tables.get(room); if (!t || !t.on) return; const p = t.ps.at(t.ti); if (!p || p.sid !== s.id || !t.dr) return s.emit('err', 'Doar pe rândul tău cu 15 piese!');
    if (gs.reduce((a, b) => a + b.length, 0) !== 15) return s.emit('err', 'Ai nevoie de 15 piese!');
    const optLaFel = gs.some(g => g.length >= 8 && new Set(g.filter(x => !isW(x, t.atu)).map(x => x.n)).size <= 1);
    const pairs = gs.filter(g => g.length === 2), singles = gs.filter(g => g.length === 1), formGroups = gs.filter(g => g.length >= 3);
    const isPairOk = g => isW(g.at(0), t.atu) || isW(g.at(1), t.atu) || (g.at(0).n === g.at(1).n && g.at(0).c === g.at(1).c);
    const fourDubleFirstHand = Boolean(p.firstTurn && pairs.length >= 4 && pairs.every(isPairOk));
    const dubleWin = pairs.length === 7 && singles.length === 1 && pairs.every(isPairOk);
    const culHandWin = singles.length === 1 && isAllSameColorHand(formGroups, t.atu);
    const formWin = culHandWin || (singles.length === 1 && formGroups.reduce((a, b) => a + b.length, 0) === 14 && formGroups.every(g => valid(g, t.atu)));
    if (!optLaFel && !dubleWin && !fourDubleFirstHand && !formWin) return s.emit('err', 'Formații invalide!');
    t.on = false;
    const base = t.target || 5, isMoz = formGroups.some(g => isMozaic(g)), isCul = Boolean(culHandWin);
    const hasJ = gs.filter(g => g.length >= 2).some(g => g.some(x => x.c === 'joker'));
    const allSame = formGroups.length >= 3 && formGroups.every(g => { const nj = g.filter(x => !isW(x, t.atu)); return nj.length > 0 && nj.every(x => x.n === nj.at(0).n); });
    const isGrand = formGroups.length >= 3 && formGroups.every(g => { const nj = g.filter(x => !isW(x, t.atu)); return g.length >= 4 && nj.length > 0 && nj.every(x => x.n === nj.at(0).n); });
    const isBete = allSame && !isGrand, firstSingle = singles.at(0), free = firstSingle ? firstSingle.at(0) : null, closedJ = Boolean(free && free.c === 'joker');
    let mult = 1, tip = 'MINIM';
    if (isCul || isGrand || dubleWin || fourDubleFirstHand || optLaFel) { mult = 6; tip = isCul ? 'SPECIAL (Culoare)' : isGrand ? 'SPECIAL (Grand Careu)' : dubleWin ? 'SPECIAL (7 Duble)' : fourDubleFirstHand ? 'SPECIAL (4 Duble la prima mână)' : 'SPECIAL (8 la fel)'; }
    else if (isBete || closedJ) { mult = 3; tip = isBete ? 'MAXIM (Bețe)' : 'JOKER PE LIBER (15)'; }
    else if (!hasJ) { mult = 2; tip = isMoz ? 'MEDIUM (Mozaic curat)' : 'MEDIUM (Curat)'; }
    const isDub = Boolean(t.jokerAtuDouble), fMult = isDub ? mult * 2 : mult;
    if (isDub) tip += ' + JOC DUBLU (x2)';
    const handPts = base * fMult;
    Reflect.set(t.scores, p.u, (Reflect.get(t.scores, p.u) || 0) + handPts);
    let tot = 0;
    t.ps.forEach(opp => { if (opp.u !== p.u) { const ou = Reflect.get(users, opp.u); const pl = Math.min((ou && ou.pts) || 0, handPts); if (ou) ou.pts = (ou.pts || 0) - pl; tot += pl; } });
    const winU = Reflect.get(users, p.u);
    if (winU) winU.pts = (winU.pts || 0) + tot;
    if (closedJ) t.stricDouble = true;
    t.winRack = Array.isArray(rack) ? rack : null; t.winGs = gs; t.win = p.u + ' — ' + tip + ' (' + handPts + '/jucător) | Încasat: +' + tot + '!';
    save(); bcastL(); bc(room);
  });
});

server.listen(process.env.PORT || 3000, () => console.log('GATA PE http://localhost:3000'));
const SB_URL = process.env.SUPABASE_URL || 'https://supabase.co';
