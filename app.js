let board = CheckersRules.createInitialBoard();
let turn = 1;       // 1 = Oq, -1 = Qora
let myColor = 1;
let history = [];
let selectedPath = []; // Ketma-ket urishda bosilgan kataklar
let lastMove = null;
let currentBestMove = null;

const boardEl = document.getElementById('board');
const arrowLayer = document.getElementById('arrowLayer');
const evalScoreEl = document.getElementById('evalScore');
const turnPromptEl = document.getElementById('turnPrompt');
const bestMoveTextEl = document.getElementById('bestMoveText');
const depthInfoEl = document.getElementById('depthInfo');
const statusLogEl = document.getElementById('statusLog');
const btnPlayBest = document.getElementById('btnPlayBest');
const aiTimeEl = document.getElementById('aiTime');

let worker = new Worker('./ai-worker.js');

function bindWorker() {
  worker.onmessage = (e) => {
    if (turn !== myColor) return;
    const { bestMove, score, depth } = e.data;
    if (typeof score === 'number') {
      const whiteScore = turn === 1 ? score : -score;
      const val = (whiteScore / 100).toFixed(1);
      evalScoreEl.textContent = (whiteScore > 0 ? '+' : '') + val;
    }
    if (depth) depthInfoEl.textContent = `Depth: ${depth}`;
    if (bestMove) {
      currentBestMove = bestMove;
      bestMoveTextEl.textContent = CheckersRules.moveToText(bestMove);
      btnPlayBest.disabled = false;
      drawBestArrow();
    }
  };
}
bindWorker();

function startAnalysis() {
  currentBestMove = null;
  btnPlayBest.disabled = true;
  drawBestArrow();

  const legal = CheckersRules.getLegalMoves(board, turn);
  if (legal.length === 0) {
    turnPromptEl.textContent = 'O‘yin tugadi:';
    bestMoveTextEl.textContent = turn === myColor ? 'YUTQAZDINGIZ' : 'G‘ALABA!';
    return;
  }

  if (turn === myColor) {
    turnPromptEl.textContent = 'Sizning eng kuchli yurishingiz:';
    bestMoveTextEl.textContent = 'Hisoblanmoqda...';
    worker.postMessage({
      boardArray: Array.from(board),
      turn,
      timeMs: parseInt(aiTimeEl.value, 10)
    });
  } else {
    turnPromptEl.textContent = 'Raqib navbati:';
    bestMoveTextEl.textContent = 'Raqib yurishini kiriting...';
    depthInfoEl.textContent = 'Ekrandagi raqib yurishini bosing';
  }
}

function makeMove(mv) {
  history.push({ board: new Int8Array(board), turn, lastMove });
  board = CheckersRules.applyMove(board, mv, turn);
  lastMove = mv;
  turn = -turn;
  selectedPath = [];
  statusLogEl.textContent = `Yurish: ${CheckersRules.moveToText(mv)}`;
  renderBoard();
  startAnalysis();
}

function renderBoard() {
  boardEl.innerHTML = '';
  const legalMoves = CheckersRules.getLegalMoves(board, turn);

  // Hozirgi tanlangan katak(lar)ga mos keluvchi keyingi kataklar
  const nextTargets = new Set();
  if (selectedPath.length > 0) {
    for (const mv of legalMoves) {
      if (mv.path.length > selectedPath.length &&
          selectedPath.every((v, idx) => mv.path[idx] === v)) {
        nextTargets.add(mv.path[selectedPath.length]);
        // Qisqa yo'l: oxirgi katakni ham ko'rsatamiz
        nextTargets.add(mv.path[mv.path.length - 1]);
      }
    }
  }

  for (let viewR = 0; viewR < 8; viewR++) {
    for (let viewC = 0; viewC < 8; viewC++) {
      const r = myColor === 1 ? viewR : 7 - viewR;
      const c = myColor === 1 ? viewC : 7 - viewC;
      const idx = r * 8 + c;
      const isDark = (r + c) % 2 === 1;

      const sq = document.createElement('div');
      sq.className = `square ${isDark ? 'dark' : 'light'}`;

      if (lastMove && (lastMove.path[0] === idx || lastMove.path[lastMove.path.length - 1] === idx)) {
        sq.classList.add('last-move');
      }
      if (selectedPath.includes(idx)) sq.classList.add('selected');
      if (nextTargets.has(idx)) sq.classList.add('legal-dot');

      const p = board[idx];
      if (p !== 0) {
        const pieceDiv = document.createElement('div');
        pieceDiv.className = `checker ${p > 0 ? 'white' : 'black'}`;
        if (Math.abs(p) === 2) pieceDiv.classList.add('king');
        sq.appendChild(pieceDiv);
      }

      sq.onclick = () => onSquareClick(idx, legalMoves);
      boardEl.appendChild(sq);
    }
  }
  drawBestArrow();
}

function onSquareClick(idx, legalMoves) {
  if (selectedPath.length === 0) {
    // Bosilgan katakdan boshlanadigan qonuniy yurish bormi?
    if (legalMoves.some(mv => mv.path[0] === idx)) {
      selectedPath = [idx];
      renderBoard();
    }
    return;
  }

  // Boshqa o'z toshini bossa tanlovni almashtiramiz
  if (legalMoves.some(mv => mv.path[0] === idx) && idx !== selectedPath[0]) {
    selectedPath = [idx];
    renderBoard();
    return;
  }

  const candidatePath = [...selectedPath, idx];

  // 1) To'liq mos keladigan yurish bormi?
  const exactMatches = legalMoves.filter(mv =>
    mv.path.length === candidatePath.length &&
    candidatePath.every((v, i) => mv.path[i] === v)
  );
  // 2) Yana davom etadigan uzunroq urish bormi?
  const longerMatches = legalMoves.filter(mv =>
    mv.path.length > candidatePath.length &&
    candidatePath.every((v, i) => mv.path[i] === v)
  );

  if (longerMatches.length > 0 && exactMatches.length === 0) {
    // Ketma-ket urishning o'rta bosqichi: davom etishni kutamiz
    selectedPath = candidatePath;
    renderBoard();
    return;
  }

  if (exactMatches.length === 1) {
    makeMove(exactMatches[0]);
    return;
  }

  // Qisqa yo'l: foydalanuvchi to'g'ridan-to'g'ri oxirgi katakni bosgan bo'lsa
  const shortcut = legalMoves.filter(mv =>
    mv.path[0] === selectedPath[0] && mv.path[mv.path.length - 1] === idx
  );
  if (shortcut.length >= 1) {
    makeMove(shortcut[0]);
    return;
  }

  selectedPath = [];
  renderBoard();
}

function idxToCoord(idx) {
  const r = Math.floor(idx / 8), c = idx % 8;
  const col = myColor === 1 ? c : 7 - c;
  const row = myColor === 1 ? r : 7 - r;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

function drawBestArrow() {
  arrowLayer.querySelectorAll('polyline').forEach(el => el.remove());
  if (turn !== myColor || !currentBestMove) return;

  const pts = currentBestMove.path.map(idxToCoord);
  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  const dx = last.x - prev.x, dy = last.y - prev.y;
  const len = Math.hypot(dx, dy) || 1;
  pts[pts.length - 1] = {
    x: last.x - (dx / len) * 20,
    y: last.y - (dy / len) * 20
  };

  const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  poly.setAttribute('points', pts.map(p => `${p.x},${p.y}`).join(' '));
  poly.setAttribute('fill', 'none');
  poly.setAttribute('stroke', '#22c55e');
  poly.setAttribute('stroke-width', '14');
  poly.setAttribute('stroke-linecap', 'round');
  poly.setAttribute('stroke-linejoin', 'round');
  poly.setAttribute('opacity', '0.9');
  poly.setAttribute('marker-end', 'url(#arrowhead)');
  arrowLayer.appendChild(poly);
}

document.getElementById('btnRoleW').onclick = () => setRole(1);
document.getElementById('btnRoleB').onclick = () => setRole(-1);

function setRole(color) {
  myColor = color;
  document.getElementById('btnRoleW').classList.toggle('active', color === 1);
  document.getElementById('btnRoleB').classList.toggle('active', color === -1);
  selectedPath = [];
  renderBoard();
  startAnalysis();
}

btnPlayBest.onclick = () => {
  if (turn === myColor && currentBestMove) makeMove(currentBestMove);
};

document.getElementById('btnUndo').onclick = () => {
  if (history.length === 0) return;
  const prev = history.pop();
  board = prev.board;
  turn = prev.turn;
  lastMove = prev.lastMove;
  selectedPath = [];
  renderBoard();
  startAnalysis();
};

document.getElementById('btnReset').onclick = () => {
  board = CheckersRules.createInitialBoard();
  turn = 1;
  history = [];
  lastMove = null;
  selectedPath = [];
  renderBoard();
  startAnalysis();
};

aiTimeEl.onchange = () => {
  if (turn === myColor) startAnalysis();
};

renderBoard();
startAnalysis();
