const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
app.use(express.static(__dirname));
const io = new Server(server, { transports: ['polling', 'websocket'], pingInterval: 10000, pingTimeout: 5000 });

app.get('/', (req, res) => { res.set('Cache-Control', 'no-store, no-cache, must-revalidate'); res.sendFile(__dirname + '/index.html'); });
app.get('/manifest.json',(q,r)=>r.json({id:'/',name:'Remi Club',short_name:'Remi Club',start_url:'/',display:'fullscreen',orientation:'landscape',background_color:'#8c7762',theme_color:'#18181b',icons:[{src:'/joker-img',sizes:'512x512',type:'image/png',purpose:'any maskable'}]}));
app.get('/sw.js',(q,r)=>{r.type('application/javascript');r.send('self.addEventListener("fetch",()=>{});');});
app.get('/status-db',(q,r)=>r.json({status:lastDbStatus,conturi:Object.keys(users)}));
app.get('/joker-img', (req, res) => {
  const f = fs.readdirSync(__dirname).find(x => /^(joker|image_).*\.(png|jpg|jpeg|webp)$/i.test(x));
  if (f) res.sendFile(__dirname + '/' + f);
  else res.status(404).end();
});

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
  const salt = users[ADM_USER]?.salt || crypto.randomBytes(16).toString('hex');
  const oldPts = users[ADM_USER]?.pts || 1000;
  users[ADM_USER] = {
    hash: hash(ADM_PASS, salt),
    salt,
    adm: true,
    pts: oldPts,
    approved: true
  };
}
ensureAdmin();

const sbHeaders = () => {
  const h = { 'apikey': SB_KEY, 'Content-Type': 'application/json' };
  if (!SB_KEY.startsWith('sb_')) h['Authorization'] = 'Bearer ' + SB_KEY;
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
        headers: { ...sbHeaders(), 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ id: 'remi_users', data: users })
      });
      lastDbStatus = res.ok ? ('OK SALVAT (' + Object.keys(users).length + ' conturi)') : ('EROARE ' + res.status + ': ' + await res.text());
    } catch (e) {
      lastDbStatus = 'EROARE RETEA: ' + e.message;
    }
  }
};

async function loadCloudUsers() {
  if (!SB_URL || !SB_KEY) { lastDbStatus = 'LIPSA CHEI SUPABASE IN RENDER'; return; }
  try {
    const r = await fetch(SB_URL + '/rest/v1/kv_store?id=eq.remi_users&select=data', {
      headers: sbHeaders()
    });
    if (!r.ok) { lastDbStatus = 'EROARE CITIRE ' + r.status + ': ' + await r.text(); return; }
    const rows = await r.json();
    if (Array.isArray(rows) && rows[0] && rows[0].data) {
      users = rows[0].data;
    }
    ensureAdmin();
    await save();
  } catch (e) {
    lastDbStatus = 'EROARE LOAD: ' + e.message;
  }
}
loadCloudUsers();

const tables = {};
[5, 10, 20].forEach((b, g) => {
  for (let i = 1; i <= 4; i++) {
    const id = String((g + 1) * 1000 + i);
    tables[id] = {
      id, name: 'Masa ' + (g * 4 + i) + ' (' + b + '/' + b * 2 + '/' + b * 3 + ')',
      ps: [], d: [], p: [], on: false, ti: 0, dr: false,
      st: b * 20, target: b, scores: {}, specs: [], win: '', atu: null
    };
  }
});

function deck() {
  const cs = ['red', 'blue', 'black', 'yellow'], d = [];
  let id = 1;
  for (let k = 0; k < 2; k++)
    for (const c of cs)
      for (let n = 1; n <= 13; n++) d.push({ id: id++, c, n });
  d.push({ id: id++, c: 'joker', n: 'J' }, { id: id++, c: 'joker', n: 'J' });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

const isW = (t, atu) => t && (Boolean(t.wasAtu) ? true : t.c === 'joker' || (atu && t.c === atu.c && t.n === atu.n));

function validCuloareGroup(g, atu) {
  if (!Array.isArray(g) || g.length < 3 || g.length > 14) return false;
  const nj = g.filter(t => !isW(t, atu));
  if (!nj.length) return true;
  if (!nj.every(t => t.c === nj[0].c)) return false;
  for (let st = 1; st <= 14 - g.length + 1; st++) {
    let ok = true;
    for (let i = 0; i < g.length; i++) {
      const t = g[i];
      if (!isW(t, atu)) {
        const exp = (st + i === 14) ? 1 : (st + i);
        if (t.n !== exp) { ok = false; break; }
      }
    }
    if (ok) return true;
  }
  return false;
}
function isAllSameColorHand(formGroups, atu) {
  if (!formGroups.length || formGroups.reduce((s, g) => s + g.length, 0) !== 14) return false;
  if (!formGroups.every(g => g.length >= 3 && validCuloareGroup(g, atu))) return false;
  const all14 = formGroups.flat().filter(t => !isW(t, atu));
  if (!all14.length) return true;
  return all14.every(t => t.c === all14[0].c);
}
function validCuloareGroup(g, atu) {
  if (!Array.isArray(g) || g.length < 3 || g.length > 14) return false;
  const nj = g.filter(t => !isW(t, atu));
  if (!nj.length) return true;
  if (!nj.every(t => t.c === nj[0].c)) return false;
  for (let st = 1; st <= 14 - g.length + 1; st++) {
    let ok = true;
    for (let i = 0; i < g.length; i++) {
      const t = g[i];
      if (!isW(t, atu)) {
        const exp = (st + i === 14) ? 1 : (st + i);
        if (t.n !== exp) { ok = false; break; }
      }
    }
    if (ok) return true;
  }
  return false;
}
function isAllSameColorHand(formGroups, atu) {
  if (!formGroups.length || formGroups.reduce((s, g) => s + g.length, 0) !== 14) return false;
  if (!formGroups.every(g => g.length >= 3 && validCuloareGroup(g, atu))) return false;
  const all14 = formGroups.flat().filter(t => !isW(t, atu));
  if (!all14.length) return true;
  return all14.every(t => t.c === all14[0].c);
}
function isCuloare(g, atu) {
  if (!Array.isArray(g) || g.length !== 14) return false;
  const nj = g.filter(t => !isW(t, atu));
  if (!nj.length) return true;
  if (!nj.every(t => t.c === nj[0].c)) return false;
  for (let i = 0; i < 14; i++) {
    const t = g[i];
    if (!isW(t, atu)) {
      const exp = i === 13 ? 1 : i + 1;
      if (t.n !== exp) return false;
    }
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
      const t = g[i];
      if (!isJ(t)) {
        const exp = st + i === 14 ? 1 : st + i;
        if (t.n !== exp) { ok = false; break; }
      }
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
  if (nj.every(t => t.n === nj[0].n) && g.length <= 12) return true;
  if (nj.every(t => t.c === nj[0].c) && g.length <= 14) {
    const chk = arr => {
      const s = [...arr].sort((a, b) => a - b);
      for (let i = 1; i < s.length; i++) if (s[i] === s[i - 1]) return false;
      return s[s.length - 1] - s[0] + 1 <= g.length;
    };
    if (chk(nj.map(t => t.n)) || chk(nj.map(t => (t.n === 1 ? 14 : t.n)))) return true;
  }
  return false;
}
function sendL(s) {
  const u = s.data.u;
  if (!u || !users[u]) return;
  const adm = !!users[u].adm;
  s.emit('lobby', {
    u, adm, pts: users[u].pts || 0, approved: users[u].approved !== false,
    tables: Object.values(tables).map(t => ({
      id: t.id, name: t.name, stake: t.st, target: t.target || 5, count: t.ps.length
    })),
    allUsers: adm ? Object.entries(users).map(([un, ud]) => {
      const tb = Object.values(tables).find(t => t.ps.some(p => p.u === un));
      return { u: un, pts: ud.pts || 0, approved: ud.approved !== false, room: tb ? tb.name : 'Lobby' };
    }) : []
  });
}

function bcastL() {
  io.sockets.sockets.forEach(s => { if (s.data.u) sendL(s); });
}

function realStart(r, isReDeal = false) {
  const t = tables[r];
  if (!t || t.ps.length < 2) return;
  if (!isReDeal) {
    const broke = t.ps.find(p => (users[p.u]?.pts || 0) < 1);
    if (broke) {
      t.shuffling = false; t.ps.forEach(p => p.ready = false); bc(r);
      const bs = io.sockets.sockets.get(broke.sid);
      if (bs) bs.emit('err', 'Ai nevoie de minim 1 punct pentru a Ă®ncepe meciul!');
      return;
    }
    const admName = Object.keys(users).find(k => users[k].adm);
    let comision = 0;
    t.ps.forEach(p => { users[p.u].pts = (users[p.u].pts || 0) - 1; comision++; });
    if (admName) users[admName].pts = (users[admName].pts || 0) + comision;
  }
  t.shuffling = false; t.d = deck(); t.atu = t.d.pop();
  t.jokerAtuDouble = Boolean((t.atu && t.atu.c === 'joker') || t.stricDouble);
  t.stricDouble = false; t.p = []; t.win = ''; t.winGs = null; t.winRack = null; t.stricVote = null;
  if(!isReDeal){t.dealer=t.dealer===undefined?0:(t.dealer+1)%t.ps.length;}const firstIdx=(t.dealer||0)%t.ps.length;t.on = true; t.ti = firstIdx; t.dr = true; t.timeLeft = 40;
  if (!t.scores) t.scores = {};
  t.ps.forEach((p, i) => {
    if (t.scores[p.u] === undefined) t.scores[p.u] = 0;
    p.ready = false; p.last = null;
    p.h = t.d.splice(0, i === firstIdx ? 15 : 14);
  });
  save(); bcastL(); bc(r);
}

function triggerShuffle(r, isReDeal) {
  const t = tables[r];
  if (!t || t.ps.length < 2 || t.shuffling) return;
  t.shuffling = true; t.win = ''; t.shuffleLeft = 5; bc(r);
  let left = 5;
  const iv = setInterval(() => {
    left--;
    if (!tables[r] || tables[r].ps.length < 2) {
      clearInterval(iv);
      if (tables[r]) tables[r].shuffling = false;
      return;
    }
    tables[r].shuffleLeft = left;
    if (left <= 0) { clearInterval(iv); realStart(r, isReDeal); } else bc(r);
  }, 1000);
}

setInterval(() => {
  Object.keys(tables).forEach(r => {
    const t = tables[r];
    if (!t || !t.on) return;
    if (t.stricVote) {
      t.stricVote.left--;
      if (t.stricVote.left <= 0) t.stricVote = null;
      bc(r); return;
    }
    t.timeLeft = (t.timeLeft || 40) - 1;
    if (t.timeLeft <= 0) {
      const p = t.ps[t.ti];
      if (p) {
        if (!t.dr && t.d.length) { p.h.push(t.d.pop()); t.dr = true; }
        if (p.h.length) { const tile = p.h.pop(); p.last = tile; t.p.push(tile); }
        t.dr = false; t.ti = (t.ti + 1) % t.ps.length; t.timeLeft = 40;
      }
    }
    bc(r);
  });
}, 1000);

function bc(r) {
  const t = tables[r];
  if (!t) return;
  const rCnt = t.ps.filter(x => x.ready).length;
  const base = {
    ps: t.ps.map(x => ({ n: x.u, c: x.h.length, pts: users[x.u]?.pts || 0, last: x.last || null, ready: !!x.ready })),
    dc: t.d.length, target: t.target || 5, scores: t.scores || {},
    on: t.on, isDouble: !!t.jokerAtuDouble, stricVote: t.stricVote,
    shuffling: !!t.shuffling, shuffleLeft: t.shuffleLeft || 0,
    readyCount: rCnt, timeLeft: t.timeLeft || 40, win: t.win, winRack: t.winRack || null, winGs: t.winGs || null, dr: t.dr,
    cur: t.ps[t.ti] ? t.ps[t.ti].u : '',
    top: t.p.length ? t.p[t.p.length - 1] : null, atu: t.atu || null
  };
  t.ps.forEach((p, i) => {
    const s = io.sockets.sockets.get(p.sid);
    if (s) s.emit('gs', { ...base, turn: t.on && t.ti === i, myReady: !!p.ready, spec: false, h: p.h });
  });
  (t.specs || []).forEach(sp => {
    const s = io.sockets.sockets.get(sp.sid);
    if (s) s.emit('gs', { ...base, turn: false, myReady: false, spec: true, h: [] });
  });
}
io.on('connection', s => {
  s.on('auth', ({ u, p, mode }) => {
    if (!u || !p || u.length < 3 || p.length < 4) return s.emit('err', 'Nume min 3, parolÄ min 4!');
    if (mode === 'register') {
      if (users[u]) return s.emit('err', 'Acest nume de utilizator este deja folosit! Alege alt nume.');
      const salt = crypto.randomBytes(16).toString('hex');
      const adm = !Object.keys(users).length;
      users[u] = { hash: hash(p, salt), salt, adm, pts: 0, approved: adm };
      save(); bcastL();
    } else {
      if (!users[u]) return s.emit('err', 'Cont inexistent!');
      if (hash(p, users[u].salt) !== users[u].hash) return s.emit('err', 'ParolÄ greČ™itÄ!');
    }
    s.data.u = u; sendL(s);
  });

  s.on('getLobby', () => sendL(s));

  s.on('newTable', ({ name, st, target }) => {
    const u = s.data.u;
    if (!u || !users[u]?.adm) return;
    const id = String(Math.floor(1000 + Math.random() * 9000));
    tables[id] = {
      id, name, ps: [], d: [], p: [], on: false, ti: 0, dr: false,
      st: st || 100, target: [1, 2, 5, 10, 20].includes(+target) ? +target : 5,
      scores: {}, specs: [], win: '', atu: null
    };
    bcastL();
  });

  s.on('editTable', ({ id, name, target }) => {
    const u = s.data.u;
    if (u && users[u]?.adm && tables[id] && name) {
      tables[id].name = name;
      if ([1, 2, 5, 10, 20].includes(+target)) tables[id].target = +target;
      bcastL();
    }
  });

  s.on('delTable', id => {
    const u = s.data.u;
    if (u && users[u]?.adm && tables[id]) { delete tables[id]; bcastL(); }
  });

  s.on('delUser', tu => {
    const u = s.data.u;
    if (u && users[u]?.adm && tu !== u && users[tu]) { delete users[tu]; save(); bcastL(); }
  });

  s.on('approveUser', ({ tu, pts }) => {
    const u = s.data.u;
    if (!u || !users[u]?.adm || !users[tu]) return;
    users[tu].approved = true;
    users[tu].pts = Math.max(0, (users[tu].pts || 0) + (+pts || 0));
    save(); bcastL();
    Object.keys(tables).forEach(r => { if (tables[r].ps.some(p => p.u === tu)) bc(r); });
  });

  s.on('adjPts', ({ tu, delta }) => {
    const u = s.data.u;
    if (!u || !users[u]?.adm || !users[tu]) return;
    users[tu].pts = Math.max(0, (users[tu].pts || 0) + delta);
    save(); bcastL();
    Object.keys(tables).forEach(r => { if (tables[r].ps.some(p => p.u === tu)) bc(r); });
  });

  s.on('joinTable', r => {
    const u = s.data.u, t = tables[r];
    if (!u || !t) return s.emit('err', 'Cod de masÄ inexistent!');
    if (!users[u].adm && users[u].approved === false) return s.emit('err', 'Contul tÄu aČ™teaptÄ aprobarea Adminului!');
    if (users[u]?.adm) {
      if (!t.specs) t.specs = [];
      t.specs = t.specs.filter(x => x.u !== u);
      t.specs.push({ sid: s.id, u });
      bcastL(); bc(r); return;
    }
    const ex = t.ps.find(x => x.u === u);
    if (ex) ex.sid = s.id;
    else {
      if (t.on || t.ps.length >= 4) return s.emit('err', 'Masa este plinÄ sau jocul a Ă®nceput!');
      if ((users[u].pts || 0) < 1) return s.emit('err', 'Ai nevoie de minim 1 punct pentru a intra la masÄ!');
      t.ps.push({ sid: s.id, u, h: [], last: null, ready: false });
    }
    bcastL(); bc(r);
  });

  s.on('leave', r => {
    const t = tables[r], u = s.data.u;
    if (!t || !u) return;
    if (users[u]?.adm) {
      if (t.specs) t.specs = t.specs.filter(x => x.u !== u);
      bc(r); return;
    }
    t.ps = t.ps.filter(x => x.u !== u);
    if (t.ps.length < 2) t.on = false;
    bcastL(); bc(r);
  });

  s.on('ready', r => {
    const t = tables[r], u = s.data.u;
    if (!t || t.on || t.shuffling) return;
    const p = t.ps.find(x => x.u === u);
    if (!p) return;
    p.ready = !p.ready;
    bc(r);
    if (t.ps.length >= 2 && t.ps.every(x => x.ready)) triggerShuffle(r, false);
  });

  s.on('startStric', r => {
  const t = tables[r], u = s.data.u;
  if (!t || !t.on || t.stricVote || !t.ps.some(x => x.u === u)) return;
  t.stricVote = { by: u, yes: [u], left: 30 };
  bc(r);
});
  s.on('ansStric', ({ room, ans }) => {
    const t = tables[room], u = s.data.u;
    if (!t || !t.on || !t.stricVote || !t.ps.some(x => x.u === u)) return;
    if (!ans) { t.stricVote = null; bc(room); return; }
    if (!t.stricVote.yes.includes(u)) t.stricVote.yes.push(u);
    if (t.stricVote.yes.length >= t.ps.length) {
      t.on = false; t.stricVote = null; t.stricDouble = true;
      triggerShuffle(room, true);
    } else bc(room);
  });

  s.on('drawAtu', r => {
  const t = tables[r];
  if (!t || !t.on || !t.atu) return;
  const p = t.ps[t.ti];
  if (!p || p.sid !== s.id || t.dr) return;
  if (p.h.length !== 14) return s.emit('err', 'Trebuie sÄ ai 14 cÄrČ›i pe tablÄ ca sÄ poČ›i lua Atu-ul!');
  const a = t.atu, all = [...p.h, a];
  const jks = all.filter(x => isW(x, t.atu)).length;
  const nonJ = all.filter(x => !isW(x, t.atu));

  // Verifica Culoare: 14 carti de aceeasi culoare (inclusiv Jokeri/Atu) + 1 carte pe liber
  let canCul = false;
  ['red', 'blue', 'black', 'yellow'].forEach(col => {
    const sc = nonJ.filter(x => x.c === col);
    if (sc.length + jks >= 14) canCul = true;
  });

  // Verifica 7 Duble: perechea exacta a Atu-ului + 6 perechi + 1 carte pe liber
  const pm = {};
  nonJ.forEach(x => { const k = x.c + '_' + x.n; pm[k] = (pm[k] || 0) + 1; });
  let pairs = 0;
  Object.values(pm).forEach(v => pairs += Math.floor(v / 2));
  const canDub = p.h.some(x => x.c === a.c && x.n === a.n) && (pairs + jks) >= 7;

  // Verifica Grand Careu / 8 la fel
  const nm = {};
  nonJ.forEach(x => nm[x.n] = (nm[x.n] || 0) + 1);
  let car = 0, jl = jks;
  Object.values(nm).forEach(v => { if (v >= 4) car++; else if (v + jl >= 4) { jl -= (4 - v); car++; } });
  const canGr = Object.values(nm).some(v => v + jks >= 8) || car >= 3;

  if (!canCul && !canDub && !canGr) {
    return s.emit('err', 'PoČ›i lua Atu-ul DOAR dacÄ ai 14 cÄrČ›i Č™i Ă®nchizi 100% acum pe Culoare, 7 Duble sau Grand Careu!');
  }
  t.atu.wasAtu = true; p.h.push(t.atu); t.atu = null; t.dr = true; bc(r);
});
s.on('drawD', r => {
    const t = tables[r];
    if (!t || !t.on) return;
    const p = t.ps[t.ti];
    if (p && p.sid === s.id && !t.dr && t.d.length) { p.h.push(t.d.pop()); t.dr = true; bc(r); }
  });

  s.on('drawP', r => {
    const t = tables[r];
    if (!t || !t.on) return;
    const p = t.ps[t.ti];
    if (p && p.sid === s.id && !t.dr && t.p.length) { p.h.push(t.p.pop()); t.dr = true; bc(r); }
  });

  s.on('disc', ({ room, tid }) => {
    const t = tables[room];
    if (!t || !t.on) return;
    const p = t.ps[t.ti];
    if (!p || p.sid !== s.id || !t.dr) return;
    const i = p.h.findIndex(x => x.id === tid);
    if (i !== -1) {
      const tile = p.h.splice(i, 1)[0];
      p.last = tile; t.p.push(tile); t.dr = false;
      t.ti = (t.ti + 1) % t.ps.length; t.timeLeft = 40;
      bc(room);
    }
  });

  s.on('close', ({ room, gs, rack }) => {
    const t = tables[room];
    if (!t || !t.on) return;
    const p = t.ps[t.ti];
    if (!p || p.sid !== s.id || !t.dr) return s.emit('err', 'Doar pe rĂ˘ndul tÄu cu 15 piese!');
    if (gs.reduce((a, b) => a + b.length, 0) !== 15) return s.emit('err', 'Ai nevoie de 15 piese!');
    const optLaFel = gs.some(g => g.length >= 8 && new Set(g.filter(x => !isW(x, t.atu)).map(x => x.n)).size <= 1);
    const pairs = gs.filter(g => g.length === 2), singles = gs.filter(g => g.length === 1), formGroups = gs.filter(g => g.length >= 3);
    const fourDubleFirstHand = Boolean(p.firstTurn && pairs.length >= 4 && pairs.every(g => isW(g[0], t.atu) || isW(g[1], t.atu) || (g[0].n === g[1].n && g[0].c === g[1].c)));
    const dubleWin = pairs.length === 7 && singles.length === 1 && pairs.every(g => isW(g[0], t.atu) || isW(g[1], t.atu) || (g[0].n === g[1].n && g[0].c === g[1].c));
    const culHandWin = singles.length === 1 && isAllSameColorHand(formGroups, t.atu); const formWin = culHandWin || (singles.length === 1 && formGroups.reduce((a, b) => a + b.length, 0) === 14 && formGroups.every(g => valid(g, t.atu)));
    if (!optLaFel && !dubleWin && !fourDubleFirstHand && !formWin) return s.emit('err', 'FormaČ›ii invalide!');
    t.on = false;
    const base = t.target || 5;
    const isMoz = formGroups.some(g => isMozaic(g));
    const isCul = Boolean(culHandWin);
    const hasJ = gs.filter(g => g.length >= 2).some(g => g.some(x => x.c === 'joker'));
    const allSame = formGroups.length >= 3 && formGroups.every(g => {
      const nj = g.filter(x => !isW(x, t.atu));
      return nj.length > 0 && nj.every(x => x.n === nj[0].n);
    });
    const isGrand = formGroups.length >= 3 && formGroups.every(g => {
      const nj = g.filter(x => !isW(x, t.atu));
      return g.length >= 4 && nj.length > 0 && nj.every(x => x.n === nj[0].n);
    });
    const isBete = allSame && !isGrand;
    const free = singles[0]?.[0];
    const closedJ = Boolean(free && free.c === 'joker');
    let mult = 1, tip = 'MINIM';
    if (isCul || isGrand || dubleWin || fourDubleFirstHand || optLaFel) {
      mult = 6;
      tip = isCul ? 'SPECIAL (Culoare)' : isGrand ? 'SPECIAL (Grand Careu)' : dubleWin ? 'SPECIAL (7 Duble)' : fourDubleFirstHand ? 'SPECIAL (4 Duble la prima mĂ˘nÄ)' : 'SPECIAL (8 la fel)';
    } else if (isBete || closedJ) {
      mult = 3;
      tip = isBete ? 'MAXIM (BeČ›e)' : 'JOKER PE LIBER (15)';
    } else if (!hasJ) {
      mult = 2;
      tip = isMoz ? 'MEDIUM (Mozaic curat)' : 'MEDIUM (Curat)';
    }
    const isDub = Boolean(t.jokerAtuDouble);
    const fMult = isDub ? mult * 2 : mult;
    if (isDub) tip += ' + JOC DUBLU (x2)';
    const handPts = base * fMult;
    t.scores[p.u] = (t.scores[p.u] || 0) + handPts;
    let tot = 0;
    t.ps.forEach(opp => {
      if (opp.u !== p.u) {
        const pl = Math.min(users[opp.u].pts || 0, handPts);
        users[opp.u].pts = (users[opp.u].pts || 0) - pl;
        tot += pl;
      }
    });
    users[p.u].pts = (users[p.u].pts || 0) + tot;
    if (closedJ) t.stricDouble = true;
    t.winRack = Array.isArray(rack) ? rack : null; t.winGs = gs; t.win = p.u + ' â€” ' + tip + ' (' + handPts + '/jucÄtor) | ĂŽncasat: +' + tot + '!';
    save(); bcastL(); bc(room);
  });
});

server.listen(process.env.PORT || 3000, () => console.log('GATA PE http://localhost:3000'));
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
