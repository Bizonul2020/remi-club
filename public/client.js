const socket = io();

const loginScreen = document.getElementById('login-screen');
const gameScreen = document.getElementById('game-screen');
const joinBtn = document.getElementById('join-btn');
const startBtn = document.getElementById('start-btn');
const deckPile = document.getElementById('deck-pile');
const discardPile = document.getElementById('discard-pile');
const playerHand = document.getElementById('player-hand');
const statusText = document.getElementById('status-text');
const playersList = document.getElementById('players-list');
const deckCount = document.getElementById('deck-count');

joinBtn.onclick = () => {
    const name = document.getElementById('player-name').value;
    socket.emit('joinGame', name);
    loginScreen.classList.add('hidden');
    gameScreen.classList.remove('hidden');
};

startBtn.onclick = () => socket.emit('startGame');
deckPile.onclick = () => socket.emit('drawDeck');
discardPile.onclick = () => socket.emit('drawDiscard');

socket.on('gameState', (state) => {
    playersList.innerText = 'Jucători: ' + state.players.map(p => `${p.name} (${p.count})`).join(' | ');
    deckCount.innerText = state.deckCount;

    if (!state.gameStarted) {
        statusText.innerText = 'Apasă Start Joc când sunt cel puțin 2 jucători';
        startBtn.classList.remove('hidden');
    } else {
        startBtn.classList.add('hidden');
        if (state.isMyTurn) {
            statusText.innerText = state.hasDrawn ? 'RÂNDUL TĂU: Dă click pe o piesă ca să o arunci!' : 'RÂNDUL TĂU: Trage o piesă din teanc sau de jos!';
        } else {
            statusText.innerText = `Mută: ${state.currentTurnName}`;
        }
    }

    if (state.topDiscard) {
        discardPile.className = `tile ${state.topDiscard.color}`;
        discardPile.innerText = state.topDiscard.num;
    } else {
        discardPile.className = 'tile empty';
        discardPile.innerText = 'GOL';
    }

    playerHand.innerHTML = '';
    state.hand.forEach(tile => {
        const div = document.createElement('div');
        div.className = `tile ${tile.color}`;
        div.innerText = tile.num;
        div.onclick = () => socket.emit('discardTile', tile.id);
        playerHand.appendChild(div);
    });
});
const socket = io();

const loginScreen = document.getElementById('login-screen');
const gameScreen = document.getElementById('game-screen');
const joinBtn = document.getElementById('join-btn');
const startBtn = document.getElementById('start-btn');
const closeBtn = document.getElementById('close-btn');
const deckPile = document.getElementById('deck-pile');
const discardPile = document.getElementById('discard-pile');
const boardGrid = document.getElementById('board-grid');
const statusText = document.getElementById('status-text');
const playersList = document.getElementById('players-list');
const deckCount = document.getElementById('deck-count');

let boardSlots = new Array(32).fill(null);
let draggedIndex = null;
let selectedIndex = null;

joinBtn.onclick = () => {
    const name = document.getElementById('player-name').value;
    socket.emit('joinGame', name);
    loginScreen.classList.add('hidden');
    gameScreen.classList.remove('hidden');
};

startBtn.onclick = () => {
    boardSlots.fill(null);
    selectedIndex = null;
    socket.emit('startGame');
};

deckPile.onclick = () => socket.emit('drawDeck');

discardPile.onclick = () => {
    if (selectedIndex !== null && boardSlots[selectedIndex]) {
        const tile = boardSlots[selectedIndex];
        selectedIndex = null;
        socket.emit('discardTile', tile.id);
    } else {
        socket.emit('drawDiscard');
    }
};

discardPile.ondragover = (e) => e.preventDefault();
discardPile.ondrop = (e) => {
    e.preventDefault();
    if (draggedIndex !== null && boardSlots[draggedIndex]) {
        const tile = boardSlots[draggedIndex];
        draggedIndex = null;
        selectedIndex = null;
        socket.emit('discardTile', tile.id);
    }
};

closeBtn.onclick = () => {
    let groups = [];
    let currentGroup = [];
    for (let i = 0; i < 32; i++) {
        if (i === 16 && currentGroup.length > 0) {
            groups.push(currentGroup);
            currentGroup = [];
        }
        if (boardSlots[i]) {
            currentGroup.push(boardSlots[i]);
        } else if (currentGroup.length > 0) {
            groups.push(currentGroup);
            currentGroup = [];
        }
    }
    if (currentGroup.length > 0) groups.push(currentGroup);
    socket.emit('closeGame', { groups });
};

socket.on('errorMsg', (msg) => alert(msg));

socket.on('gameState', (state) => {
    playersList.innerText = 'Jucători: ' + state.players.map(p => `${p.name} (${p.count})`).join(' | ');
    deckCount.innerText = state.deckCount;

    if (state.winnerMessage) {
        statusText.innerText = state.winnerMessage;
        startBtn.classList.remove('hidden');
    } else if (!state.gameStarted) {
        statusText.innerText = 'Apasă Start Joc când sunt cel puțin 2 jucători';
        startBtn.classList.remove('hidden');
    } else {
        startBtn.classList.add('hidden');
        if (state.isMyTurn) {
            statusText.innerText = state.hasDrawn
                ? 'RÂNDUL TĂU: Aranjează piesele și aruncă una (Dublu-click sau trage jos)!'
                : 'RÂNDUL TĂU: Trage o piesă din teanc sau de jos!';
        } else {
            statusText.innerText = `Mută: ${state.currentTurnName}`;
        }
    }

    if (state.topDiscard) {
        discardPile.className = `tile ${state.topDiscard.color}`;
        discardPile.innerText = state.topDiscard.num;
    } else {
        discardPile.className = 'tile empty';
        discardPile.innerText = 'GOL';
    }

    syncBoardWithHand(state.hand);
    renderBoard();
});

function syncBoardWithHand(serverHand) {
    const serverIds = new Set(serverHand.map(t => t.id));
    for (let i = 0; i < 32; i++) {
        if (boardSlots[i] && !serverIds.has(boardSlots[i].id)) {
            boardSlots[i] = null;
        }
    }
    const currentIds = new Set(boardSlots.filter(Boolean).map(t => t.id));
    serverHand.forEach(tile => {
        if (!currentIds.has(tile.id)) {
            const emptyIdx = boardSlots.findIndex(s => s === null);
            if (emptyIdx !== -1) boardSlots[emptyIdx] = tile;
        }
    });
}

function swapSlots(fromIdx, toIdx) {
    if (fromIdx === toIdx) return;
    const temp = boardSlots[toIdx];
    boardSlots[toIdx] = boardSlots[fromIdx];
    boardSlots[fromIdx] = temp;
    selectedIndex = null;
    draggedIndex = null;
    renderBoard();
}

function renderBoard() {
    boardGrid.innerHTML = '';
    for (let i = 0; i < 32; i++) {
        const slot = document.createElement('div');
        slot.className = 'slot';

        slot.onclick = () => {
            if (selectedIndex !== null && !boardSlots[i]) {
                swapSlots(selectedIndex, i);
            }
        };

        slot.ondragover = (e) => e.preventDefault();
        slot.ondrop = (e) => {
            e.preventDefault();
            if (draggedIndex !== null) {
                swapSlots(draggedIndex, i);
            }
        };

        const tile = boardSlots[i];
        if (tile) {
            const div = document.createElement('div');
            div.className = `tile ${tile.color}` + (selectedIndex === i ? ' selected' : '');
            div.innerText = tile.num;
            div.draggable = true;

            div.ondragstart = (e) => {
                draggedIndex = i;
                if (e.dataTransfer) {
                    e.dataTransfer.setData('text/plain', i.toString());
                }
            };

            div.onclick = (e) => {
                e.stopPropagation();
                if (selectedIndex === null) {
                    selectedIndex = i;
                    renderBoard();
                } else if (selectedIndex === i) {
                    selectedIndex = null;
                    renderBoard();
                } else {
                    swapSlots(selectedIndex, i);
                }
            };

            div.ondblclick = () => {
                selectedIndex = null;
                socket.emit('discardTile', tile.id);
            };

            slot.appendChild(div);
        }
        boardGrid.appendChild(slot);
    }
}
const socket = io();

let myUsername = '';
let activeClubId = null;
let boardSlots = new Array(32).fill(null);
let draggedIndex = null;
let selectedIndex = null;

function showScreen(id) {
    ['auth-screen', 'lobby-screen', 'club-screen', 'game-screen'].forEach(s => {
        document.getElementById(s).classList.add('hidden');
    });
    document.getElementById(id).classList.remove('hidden');
}

// 1. AUTENTIFICARE
document.getElementById('auth-btn').onclick = () => {
    const username = document.getElementById('auth-user').value;
    const password = document.getElementById('auth-pass').value;
    socket.emit('auth', { username, password });
};

socket.on('authError', (msg) => alert(msg));
socket.on('clubError', (msg) => alert(msg));
socket.on('errorMsg', (msg) => alert(msg));

socket.on('authSuccess', (data) => {
    myUsername = data.username;
    document.getElementById('welcome-user').innerText = myUsername + (data.isSuperAdmin ? ' (Super-Admin)' : '');
    renderMyClubs(data.clubs);
    showScreen('lobby-screen');
});

function renderMyClubs(clubs) {
    const list = document.getElementById('my-clubs-list');
    list.innerHTML = clubs.length === 0 ? '<p>Nu ești încă în niciun club.</p>' : '';
    clubs.forEach(c => {
        const btn = document.createElement('button');
        btn.innerText = `${c.name} (ID: ${c.id})`;
        btn.onclick = () => socket.emit('joinClub', c.id);
        list.appendChild(btn);
    });
}

// 2. CLUBURI
document.getElementById('create-club-btn').onclick = () => {
    const name = document.getElementById('new-club-name').value;
    socket.emit('createClub', name);
};

socket.on('clubCreated', (club) => {
    alert(`Club creat! ID-ul clubului tău este: ${club.id}. Trimite acest ID prietenilor!`);
    socket.emit('joinClub', club.id);
});

document.getElementById('join-club-btn').onclick = () => {
    const id = document.getElementById('join-club-id').value;
    socket.emit('joinClub', id);
};

document.getElementById('back-lobby-btn').onclick = () => showScreen('lobby-screen');

socket.on('enteredClub', ({ club }) => {
    activeClubId = club.id;
    updateClubUI(club);
    showScreen('club-screen');
});

socket.on('clubData', (club) => {
    if (club.id === activeClubId) updateClubUI(club);
});

function updateClubUI(club) {
    document.getElementById('club-title').innerText = `${club.name} (ID: ${club.id})`;
    document.getElementById('my-points').innerText = club.members[myUsername]?.points ?? 0;

    const isOwner = club.owner === myUsername;
    const membersDiv = document.getElementById('members-list');
    membersDiv.innerHTML = '';

    Object.entries(club.members).forEach(([user, info]) => {
        const row = document.createElement('div');
        row.className = 'member-row';
        row.innerHTML = `<span><strong>${user}</strong> (${info.role}) - ${info.points} pct</span>`;

        if (isOwner) {
            const controls = document.createElement('div');
            const addBtn = document.createElement('button');
            addBtn.className = 'btn-plus';
            addBtn.innerText = '+100';
            addBtn.onclick = () => socket.emit('adminAdjustPoints', { clubId: club.id, targetUser: user, amount: 100 });

            const subBtn = document.createElement('button');
            subBtn.className = 'btn-minus';
            subBtn.innerText = '-100';
            subBtn.onclick = () => socket.emit('adminAdjustPoints', { clubId: club.id, targetUser: user, amount: -100 });

            controls.appendChild(addBtn);
            controls.appendChild(subBtn);
            row.appendChild(controls);
        }
        membersDiv.appendChild(row);
    });
}

// 3. MASA DE JOC
document.getElementById('enter-table-btn').onclick = () => {
    const stake = document.getElementById('table-stake').value;
    socket.emit('joinTable', { clubId: activeClubId, stake });
};

socket.on('joinedTable', () => {
    boardSlots.fill(null);
    showScreen('game-screen');
});

document.getElementById('start-btn').onclick = () => {
    boardSlots.fill(null);
    socket.emit('startGame', activeClubId);
};

document.getElementById('deck-pile').onclick = () => socket.emit('drawDeck', activeClubId);

const discardPile = document.getElementById('discard-pile');
discardPile.onclick = () => {
    if (selectedIndex !== null && boardSlots[selectedIndex]) {
        const tile = boardSlots[selectedIndex];
        selectedIndex = null;
        socket.emit('discardTile', { clubId: activeClubId, tileId: tile.id });
    } else {
        socket.emit('drawDiscard', activeClubId);
    }
};

discardPile.ondragover = (e) => e.preventDefault();
discardPile.ondrop = (e) => {
    e.preventDefault();
    if (draggedIndex !== null && boardSlots[draggedIndex]) {
        const tile = boardSlots[draggedIndex];
        draggedIndex = null;
        selectedIndex = null;
        socket.emit('discardTile', { clubId: activeClubId, tileId: tile.id });
    }
};

document.getElementById('close-btn').onclick = () => {
    let groups = [];
    let currentGroup = [];
    for (let i = 0; i < 32; i++) {
        if (i === 16 && currentGroup.length > 0) {
            groups.push(currentGroup);
            currentGroup = [];
        }
        if (boardSlots[i]) {
            currentGroup.push(boardSlots[i]);
        } else if (currentGroup.length > 0) {
            groups.push(currentGroup);
            currentGroup = [];
        }
    }
    if (currentGroup.length > 0) groups.push(currentGroup);
    socket.emit('closeGame', { clubId: activeClubId, groups });
};

socket.on('gameState', (state) => {
    document.getElementById('players-list').innerText = 'La masă: ' + state.players.map(p => `${p.name} (${p.count})`).join(' | ');
    document.getElementById('deck-count').innerText = state.deckCount;
    document.getElementById('pot-amount').innerText = state.pot;

    const startBtn = document.getElementById('start-btn');
    const statusText = document.getElementById('status-text');

    if (state.winnerMessage) {
        statusText.innerText = state.winnerMessage;
        startBtn.classList.remove('hidden');
    } else if (!state.gameStarted) {
        statusText.innerText = `Miză: ${state.stake} pct | Apasă Start Joc`;
        startBtn.classList.remove('hidden');
    } else {
        startBtn.classList.add('hidden');
        statusText.innerText = state.isMyTurn
            ? (state.hasDrawn ? 'RÂNDUL TĂU: Aranjează și aruncă o piesă!' : 'RÂNDUL TĂU: Trage o piesă!')
            : `Mută: ${state.currentTurnName}`;
    }

    if (state.topDiscard) {
        discardPile.className = `tile ${state.topDiscard.color}`;
        discardPile.innerText = state.topDiscard.num;
    } else {
        discardPile.className = 'tile empty';
        discardPile.innerText = 'GOL';
    }

    syncBoardWithHand(state.hand);
    renderBoard();
});

function syncBoardWithHand(serverHand) {
    const serverIds = new Set(serverHand.map(t => t.id));
    for (let i = 0; i < 32; i++) {
        if (boardSlots[i] && !serverIds.has(boardSlots[i].id)) boardSlots[i] = null;
    }
    const currentIds = new Set(boardSlots.filter(Boolean).map(t => t.id));
    serverHand.forEach(tile => {
        if (!currentIds.has(tile.id)) {
            const emptyIdx = boardSlots.findIndex(s => s === null);
            if (emptyIdx !== -1) boardSlots[emptyIdx] = tile;
        }
    });
}

function swapSlots(fromIdx, toIdx) {
    if (fromIdx === toIdx) return;
    const temp = boardSlots[toIdx];
    boardSlots[toIdx] = boardSlots[fromIdx];
    boardSlots[fromIdx] = temp;
    selectedIndex = null;
    draggedIndex = null;
    renderBoard();
}

function renderBoard() {
    const boardGrid = document.getElementById('board-grid');
    boardGrid.innerHTML = '';
    for (let i = 0; i < 32; i++) {
        const slot = document.createElement('div');
        slot.className = 'slot';
        slot.onclick = () => { if (selectedIndex !== null && !boardSlots[i]) swapSlots(selectedIndex, i); };
        slot.ondragover = (e) => e.preventDefault();
        slot.ondrop = (e) => { e.preventDefault(); if (draggedIndex !== null) swapSlots(draggedIndex, i); };

        const tile = boardSlots[i];
        if (tile) {
            const div = document.createElement('div');
            div.className = `tile ${tile.color}` + (selectedIndex === i ? ' selected' : '');
            div.innerText = tile.num;
            div.draggable = true;
            div.ondragstart = (e) => { draggedIndex = i; e.dataTransfer?.setData('text/plain', i); };
            div.onclick = (e) => {
                e.stopPropagation();
                if (selectedIndex === null) { selectedIndex = i; renderBoard(); }
                else if (selectedIndex === i) { selectedIndex = null; renderBoard(); }
                else swapSlots(selectedIndex, i);
            };
            div.ondblclick = () => {
                selectedIndex = null;
                socket.emit('discardTile', { clubId: activeClubId, tileId: tile.id });
            };
            slot.appendChild(div);
        }
        boardGrid.appendChild(slot);
    }
}
