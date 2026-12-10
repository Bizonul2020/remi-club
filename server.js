const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

let players = [];
let deck = [];
let discardPile = [];
let turnIndex = 0;
let hasDrawn = false;
let gameStarted = false;

function createDeck() {
    const colors = ['red', 'blue', 'black', 'yellow'];
    let newDeck = [];
    let id = 1;
    for (let set = 0; set < 2; set++) {
        for (let color of colors) {
            for (let num = 1; num <= 13; num++) {
                newDeck.push({ id: id++, color, num, isJoker: false });
            }
        }
    }
    newDeck.push({ id: id++, color: 'joker', num: 'J', isJoker: true });
    newDeck.push({ id: id++, color: 'joker', num: 'J', isJoker: true });

    for (let i = newDeck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [newDeck[i], newDeck[j]] = [newDeck[j], newDeck[i]];
    }
    return newDeck;
}

function broadcastState() {
    players.forEach((p, idx) => {
        io.to(p.id).emit('gameState', {
            players: players.map(pl => ({ id: pl.id, name: pl.name, count: pl.hand.length })),
            hand: p.hand,
            deckCount: deck.length,
            topDiscard: discardPile[discardPile.length - 1] || null,
            isMyTurn: gameStarted && turnIndex === idx,
            hasDrawn: hasDrawn,
            gameStarted: gameStarted,
            currentTurnName: players[turnIndex] ? players[turnIndex].name : ''
        });
    });
}

io.on('connection', (socket) => {
    socket.on('joinGame', (name) => {
        if (gameStarted || players.length >= 4) return;
        players.push({ id: socket.id, name: name || `Jucător ${players.length + 1}`, hand: [] });
        broadcastState();
    });

    socket.on('startGame', () => {
        if (players.length < 2 || gameStarted) return;
        deck = createDeck();
        discardPile = [];
        gameStarted = true;
        turnIndex = 0;
        hasDrawn = true;

        players.forEach((p, idx) => {
            const count = idx === 0 ? 15 : 14;
            p.hand = deck.splice(0, count);
        });
        broadcastState();
    });

    socket.on('drawDeck', () => {
        const p = players[turnIndex];
        if (!gameStarted || !p || p.id !== socket.id || hasDrawn || deck.length === 0) return;
        p.hand.push(deck.pop());
        hasDrawn = true;
        broadcastState();
    });

    socket.on('drawDiscard', () => {
        const p = players[turnIndex];
        if (!gameStarted || !p || p.id !== socket.id || hasDrawn || discardPile.length === 0) return;
        p.hand.push(discardPile.pop());
        hasDrawn = true;
        broadcastState();
    });

    socket.on('discardTile', (tileId) => {
        const p = players[turnIndex];
        if (!gameStarted || !p || p.id !== socket.id || !hasDrawn) return;
        const tileIndex = p.hand.findIndex(t => t.id === tileId);
        if (tileIndex === -1) return;

        const [discarded] = p.hand.splice(tileIndex, 1);
        discardPile.push(discarded);
        hasDrawn = false;
        turnIndex = (turnIndex + 1) % players.length;
        broadcastState();
    });

    socket.on('disconnect', () => {
        players = players.filter(p => p.id !== socket.id);
        if (players.length < 2) {
            gameStarted = false;
            turnIndex = 0;
        }
        broadcastState();
    });
});

server.listen(3000, () => {
    console.log('Serverul ruleaza pe http://localhost:3000');
});
const express = require('express');
const http = require('http');
const fs = require('fs');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

const DB_FILE = './database.json';
let db = { users: {}, clubs: {} };

if (fs.existsSync(DB_FILE)) {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
function saveDB() {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

// Starea meselor de joc pe cluburi: tables[clubId]
let tables = {};

function getTable(clubId) {
    if (!tables[clubId]) {
        tables[clubId] = {
            players: [],
            deck: [],
            discardPile: [],
            turnIndex: 0,
            hasDrawn: false,
            gameStarted: false,
            winnerMessage: '',
            stake: 100,
            pot: 0
        };
    }
    return tables[clubId];
}

function createDeck() {
    const colors = ['red', 'blue', 'black', 'yellow'];
    let newDeck = [];
    let id = 1;
    for (let set = 0; set < 2; set++) {
        for (let color of colors) {
            for (let num = 1; num <= 13; num++) {
                newDeck.push({ id: id++, color, num, isJoker: false });
            }
        }
    }
    newDeck.push({ id: id++, color: 'joker', num: 'J', isJoker: true });
    newDeck.push({ id: id++, color: 'joker', num: 'J', isJoker: true });

    for (let i = newDeck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [newDeck[i], newDeck[j]] = [newDeck[j], newDeck[i]];
    }
    return newDeck;
}

function isValidGroup(group) {
    if (group.length < 3) return false;
    const nonJokers = group.filter(t => !t.isJoker);
    if (nonJokers.length === 0) return true;

    if (group.length <= 4) {
        const num = nonJokers[0].num;
        const colors = new Set(nonJokers.map(t => t.color));
        if (nonJokers.every(t => t.num === num) && colors.size === nonJokers.length) return true;
    }

    const color = nonJokers[0].color;
    if (!nonJokers.every(t => t.color === color)) return false;

    const nums = nonJokers.map(t => t.num).sort((a, b) => a - b);
    for (let i = 1; i < nums.length; i++) {
        if (nums[i] === nums[i - 1]) return false;
    }

    let jokersNeeded = 0;
    for (let i = 1; i < nums.length; i++) {
        jokersNeeded += (nums[i] - nums[i - 1] - 1);
    }
    return jokersNeeded <= (group.length - nonJokers.length);
}

function sendClubUpdate(clubId) {
    const club = db.clubs[clubId];
    if (!club) return;
    io.to(`club_${clubId}`).emit('clubData', club);
}

function broadcastTable(clubId) {
    const t = getTable(clubId);
    t.players.forEach((p, idx) => {
        io.to(p.socketId).emit('gameState', {
            players: t.players.map(pl => ({ name: pl.username, count: pl.hand.length })),
            hand: p.hand,
            deckCount: t.deck.length,
            topDiscard: t.discardPile[t.discardPile.length - 1] || null,
            isMyTurn: t.gameStarted && t.turnIndex === idx,
            hasDrawn: t.hasDrawn,
            gameStarted: t.gameStarted,
            currentTurnName: t.players[t.turnIndex] ? t.players[t.turnIndex].username : '',
            winnerMessage: t.winnerMessage,
            stake: t.stake,
            pot: t.pot
        });
    });
}

io.on('connection', (socket) => {
    let currentUser = null;
    let currentClubId = null;

    socket.on('auth', ({ username, password }) => {
        if (!username || !password) return socket.emit('authError', 'Completează numele și parola!');
        const userKey = username.trim().toLowerCase();

        if (!db.users[userKey]) {
            const isFirst = Object.keys(db.users).length === 0;
            db.users[userKey] = {
                username: username.trim(),
                password,
                isSuperAdmin: isFirst || userKey === 'admin',
                clubs: []
            };
            saveDB();
        } else if (db.users[userKey].password !== password) {
            return socket.emit('authError', 'Parolă incorectă!');
        }

        currentUser = db.users[userKey];
        socket.emit('authSuccess', {
            username: currentUser.username,
            isSuperAdmin: currentUser.isSuperAdmin,
            clubs: currentUser.clubs.map(cid => db.clubs[cid]).filter(Boolean)
        });
    });

    socket.on('createClub', (clubName) => {
        if (!currentUser || !clubName) return;
        const clubId = Math.floor(1000 + Math.random() * 9000).toString();
        db.clubs[clubId] = {
            id: clubId,
            name: clubName.trim(),
            owner: currentUser.username,
            members: {
                [currentUser.username]: { points: 1000, role: 'Admin' }
            }
        };
        currentUser.clubs.push(clubId);
        saveDB();
        socket.emit('clubCreated', db.clubs[clubId]);
    });

    socket.on('joinClub', (clubId) => {
        if (!currentUser || !clubId) return;
        const club = db.clubs[clubId.trim()];
        if (!club) return socket.emit('clubError', 'ID-ul clubului nu există!');

        if (!club.members[currentUser.username]) {
            club.members[currentUser.username] = { points: 0, role: 'Membru' };
            currentUser.clubs.push(club.id);
            saveDB();
        }
        currentClubId = club.id;
        socket.join(`club_${club.id}`);
        socket.emit('enteredClub', { club, username: currentUser.username });
        sendClubUpdate(club.id);
    });

    socket.on('adminAdjustPoints', ({ clubId, targetUser, amount }) => {
        if (!currentUser) return;
        const club = db.clubs[clubId];
        if (!club || (club.owner !== currentUser.username && !currentUser.isSuperAdmin)) return;
        if (!club.members[targetUser]) return;

        club.members[targetUser].points += Number(amount);
        if (club.members[targetUser].points < 0) club.members[targetUser].points = 0;
        saveDB();
        sendClubUpdate(clubId);
    });

    socket.on('joinTable', ({ clubId, stake }) => {
        if (!currentUser) return;
        const club = db.clubs[clubId];
        const t = getTable(clubId);
        if (!club || t.gameStarted || t.players.length >= 4) return;
        if (t.players.some(p => p.username === currentUser.username)) return;

        if (t.players.length === 0 && stake > 0) {
            t.stake = Number(stake);
        }

        t.players.push({
            socketId: socket.id,
            username: currentUser.username,
            hand: []
        });
        socket.emit('joinedTable');
        broadcastTable(clubId);
    });

    socket.on('startGame', (clubId) => {
        const t = getTable(clubId);
        const club = db.clubs[clubId];
        if (!club || t.players.length < 2 || t.gameStarted) return;

        // Verifica daca toti au puncte pentru miza
        for (let p of t.players) {
            if ((club.members[p.username]?.points || 0) < t.stake) {
                return io.to(p.socketId).emit('errorMsg', `Nu ai suficiente puncte (${t.stake} necesare) pentru a începe!`);
            }
        }

        // Retrage miza de la fiecare jucator in pot
        t.pot = 0;
        t.players.forEach(p => {
            club.members[p.username].points -= t.stake;
            t.pot += t.stake;
        });
        saveDB();
        sendClubUpdate(clubId);

        t.deck = createDeck();
        t.discardPile = [];
        t.gameStarted = true;
        t.winnerMessage = '';
        t.turnIndex = 0;
        t.hasDrawn = true;

        t.players.forEach((p, idx) => {
            p.hand = t.deck.splice(0, idx === 0 ? 15 : 14);
        });
        broadcastTable(clubId);
    });

    socket.on('drawDeck', (clubId) => {
        const t = getTable(clubId);
        const p = t.players[t.turnIndex];
        if (!t.gameStarted || !p || p.socketId !== socket.id || t.hasDrawn || t.deck.length === 0) return;
        p.hand.push(t.deck.pop());
        t.hasDrawn = true;
        broadcastTable(clubId);
    });

    socket.on('drawDiscard', (clubId) => {
        const t = getTable(clubId);
        const p = t.players[t.turnIndex];
        if (!t.gameStarted || !p || p.socketId !== socket.id || t.hasDrawn || t.discardPile.length === 0) return;
        p.hand.push(t.discardPile.pop());
        t.hasDrawn = true;
        broadcastTable(clubId);
    });

    socket.on('discardTile', ({ clubId, tileId }) => {
        const t = getTable(clubId);
        const p = t.players[t.turnIndex];
        if (!t.gameStarted || !p || p.socketId !== socket.id || !t.hasDrawn) return;
        const idx = p.hand.findIndex(tile => tile.id === tileId);
        if (idx === -1) return;

        t.discardPile.push(p.hand.splice(idx, 1)[0]);
        t.hasDrawn = false;
        t.turnIndex = (t.turnIndex + 1) % t.players.length;
        broadcastTable(clubId);
    });

    socket.on('closeGame', ({ clubId, groups }) => {
        const t = getTable(clubId);
        const club = db.clubs[clubId];
        const p = t.players[t.turnIndex];
        if (!t.gameStarted || !p || p.socketId !== socket.id || !t.hasDrawn) return;

        const allValid = groups.length > 0 && groups.every(g => isValidGroup(g));
        const totalTiles = groups.reduce((acc, g) => acc + g.length, 0);

        if (allValid && totalTiles === 14) {
            t.gameStarted = false;
            club.members[p.username].points += t.pot;
            saveDB();
            sendClubUpdate(clubId);
            t.winnerMessage = `🏆 ${p.username} A ÎNCHIS ȘI A CÂȘTIGAT POTUL DE ${t.pot} PUNCTE!`;
            broadcastTable(clubId);
        } else {
            socket.emit('errorMsg', 'Formațiile de pe tablă nu sunt valide sau nu ai 14 piese aranjate!');
        }
    });

    server.listen(3000, () => {
    console.log('Remi Club server pornit pe http://localhost:3000');
});

