io.on('connection', s => {
  s.on('googleAuth', ({ email, name }) => {
    const em = (email || '').trim().toLowerCase();
    if (!em) return s.emit('err', 'Nu s-a putut citi contul Google/Apple!');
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
  s.on('getLobby', () => sendL(s));
  s.on('approveUser', ({ tu, pts }) => { const u = s.data.u, ud = u ? Reflect.get(users, u) : null, td = Reflect.get(users, tu); if (!ud || !ud.adm || !td) return; td.approved = true; td.pts = Math.max(0, (td.pts || 0) + (+pts || 0)); save(); bcastL(); });
  s.on('adjPts', ({ tu, delta }) => { const u = s.data.u, ud = u ? Reflect.get(users, u) : null, td = Reflect.get(users, tu); if (!ud || !ud.adm || !td) return; td.pts = Math.max(0, (td.pts || 0) + delta); save(); bcastL(); });
  s.on('delUser', ({ tu }) => { const u = s.data.u, ud = u ? Reflect.get(users, u) : null; if (!ud || !ud.adm || !tu || tu === u || !Reflect.get(users, tu)) return; Reflect.deleteProperty(users, tu); save(); bcastL(); });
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
