importScripts('./rules.js');

const INF = 100000;
let stopTime = 0;
let aborted = false;
let tt = new Map();

// Pozitsiyani baholash funksiyasi (Rus shashkasi uchun moslangan)
function evaluate(board, turn) {
  let score = 0;
  let wCount = 0, bCount = 0;

  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p === 0) continue;
    const r = Math.floor(i / 8), c = i % 8;

    let val = 0;
    if (p === 1) {
      wCount++;
      val = 100 + (7 - r) * 6; // Oldinga intilish
      if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 10; // Markaz nazorati
      if (r === 7 && (c === 0 || c === 4)) val += 12;      // Orqa qator himoyasi
      score += val;
    } else if (p === 2) {
      wCount++;
      val = 360;
      if (r + c === 7 || r === c) val += 18; // Katta yo'l (diagonal) nazorati
      score += val;
    } else if (p === -1) {
      bCount++;
      val = 100 + r * 6;
      if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 10;
      if (r === 0 && (c === 3 || c === 7)) val += 12;
      score -= val;
    } else if (p === -2) {
      bCount++;
      val = 360;
      if (r + c === 7 || r === c) val += 18;
      score -= val;
    }
  }

  if (wCount === 0) return turn === 1 ? -INF : INF;
  if (bCount === 0) return turn === 1 ? INF : -INF;

  return turn === 1 ? score : -score;
}

function boardKey(board, turn) {
  let s = turn === 1 ? 'w' : 'b';
  for (let i = 0; i < 64; i++) {
    if ((Math.floor(i / 8) + (i % 8)) % 2 === 1) s += board[i];
  }
  return s;
}

function orderMoves(moves, ttBestKey) {
  return moves.sort((a, b) => {
    const aKey = a.path.join(',');
    const bKey = b.path.join(',');
    if (aKey === ttBestKey) return -1;
    if (bKey === ttBestKey) return 1;
    const scoreA = a.captures.length * 100 + (a.becomesKing ? 50 : 0);
    const scoreB = b.captures.length * 100 + (b.becomesKing ? 50 : 0);
    return scoreB - scoreA;
  });
}

function alphabeta(board, turn, depth, alpha, beta, ply) {
  if ((ply & 15) === 0 && performance.now() > stopTime) {
    aborted = true;
    return 0;
  }

  const key = boardKey(board, turn);
  const ttEntry = tt.get(key);
  if (ttEntry && ttEntry.depth >= depth) {
    if (ttEntry.flag === 0) return ttEntry.score;
    if (ttEntry.flag === -1 && ttEntry.score <= alpha) return alpha;
    if (ttEntry.flag === 1 && ttEntry.score >= beta) return beta;
  }

  const moves = CheckersRules.getLegalMoves(board, turn);
  if (moves.length === 0) return -INF + ply; // Yurish qolmasa yutqazish

  // Quiescence: agar oxirgi qadamda urish majburiy bo'lsa, chuqurlikni davom ettiramiz
  if (depth <= 0 && moves[0].captures.length === 0) {
    return evaluate(board, turn);
  }

  orderMoves(moves, ttEntry ? ttEntry.bestMoveKey : null);

  let bestScore = -INF - 1;
  let bestMoveKey = null;
  const origAlpha = alpha;
  const nextDepth = depth <= 0 ? 0 : depth - 1;

  for (const mv of moves) {
    const nextBoard = CheckersRules.applyMove(board, mv, turn);
    const score = -alphabeta(nextBoard, -turn, nextDepth, -beta, -alpha, ply + 1);
    if (aborted) return 0;

    if (score > bestScore) {
      bestScore = score;
      bestMoveKey = mv.path.join(',');
    }
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }

  if (tt.size > 150000) tt.clear();
  tt.set(key, {
    depth,
    score: bestScore,
    bestMoveKey,
    flag: bestScore <= origAlpha ? -1 : (bestScore >= beta ? 1 : 0)
  });

  return bestScore;
}

self.onmessage = (e) => {
  const { boardArray, turn, timeMs } = e.data;
  const board = new Int8Array(boardArray);
  const moves = CheckersRules.getLegalMoves(board, turn);

  if (moves.length === 0) {
    self.postMessage({ done: true, bestMove: null, score: -INF, depth: 0 });
    return;
  }
  if (moves.length === 1) {
    self.postMessage({ done: true, bestMove: moves[0], score: 0, depth: 1 });
    return;
  }

  stopTime = performance.now() + (timeMs || 1800);
  aborted = false;

  let bestMove = moves[0];
  let bestScore = 0;

  // Iterative Deepening: 1 dan 16 qadamgacha chuqurlashib boradi
  for (let depth = 1; depth <= 16; depth++) {
    let curBest = null;
    let curScore = -INF - 1;
    let alpha = -INF;

    orderMoves(moves, bestMove.path.join(','));

    for (const mv of moves) {
      const nextBoard = CheckersRules.applyMove(board, mv, turn);
      const sc = -alphabeta(nextBoard, -turn, depth - 1, -INF, -alpha, 1);
      if (aborted) break;
      if (sc > curScore) {
        curScore = sc;
        curBest = mv;
      }
      if (sc > alpha) alpha = sc;
    }

    if (aborted) break;
    if (curBest) {
      bestMove = curBest;
      bestScore = curScore;
      self.postMessage({ done: false, bestMove, score: bestScore, depth });
    }
    if (Math.abs(bestScore) > INF - 50) break; // Aniq yutuq topilsa to'xtaydi
  }

  self.postMessage({ done: true, bestMove, score: bestScore, depth: 'OK' });
};
