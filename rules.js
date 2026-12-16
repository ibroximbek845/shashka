/**
 * Rus shashkasi qoidalari:
 * 0 = bo'sh, 1 = oq tosh, 2 = oq damka, -1 = qora tosh, -2 = qora damka
 */
const CheckersRules = (() => {
  const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

  function createInitialBoard() {
    const b = new Int8Array(64);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if ((r + c) % 2 === 1) {
          if (r < 3) b[r * 8 + c] = -1;     // Qoralar tepada
          else if (r > 4) b[r * 8 + c] = 1; // Oqlar pastda
        }
      }
    }
    return b;
  }

  function idxToName(idx) {
    const r = Math.floor(idx / 8), c = idx % 8;
    return 'abcdefgh'[c] + (8 - r);
  }

  function moveToText(mv) {
    return mv.path.map(idxToName).join(mv.captures.length ? '×' : '→');
  }

  function isSameColor(piece, turn) {
    return turn === 1 ? (piece === 1 || piece === 2) : (piece === -1 || piece === -2);
  }

  function isEnemy(piece, turn) {
    return turn === 1 ? (piece === -1 || piece === -2) : (piece === 1 || piece === 2);
  }

  // Ketma-ket urishlarni rekursiv topish
  function findCaptureChains(board, idx, turn, isKing, path, captures, outMoves) {
    const r = Math.floor(idx / 8), c = idx % 8;
    let foundAny = false;

    for (const [dr, dc] of DIRS) {
      if (!isKing) {
        // Oddiy tosh: 4 tomonga 1 katak oshib uradi
        const mr = r + dr, mc = c + dc;
        const lr = r + 2 * dr, lc = c + 2 * dc;
        if (lr < 0 || lr >= 8 || lc < 0 || lc >= 8) continue;

        const midIdx = mr * 8 + mc;
        const landIdx = lr * 8 + lc;
        if (isEnemy(board[midIdx], turn) && board[landIdx] === 0) {
          foundAny = true;
          const savedEnemy = board[midIdx];
          board[midIdx] = 9; // Vaqtincha belgilaymiz (qayta sakramaslik uchun)

          const promoted = (turn === 1 && lr === 0) || (turn === -1 && lr === 7);
          path.push(landIdx);
          captures.push(midIdx);

          const hadSub = findCaptureChains(board, landIdx, turn, isKing || promoted, path, captures, outMoves);
          if (!hadSub) {
            outMoves.push({
              path: path.slice(),
              captures: captures.slice(),
              becomesKing: isKing || promoted
            });
          }

          captures.pop();
          path.pop();
          board[midIdx] = savedEnemy;
        }
      } else {
        // Uchuvchi Damka: diagonal bo'ylab dushman toshini izlaydi
        let sr = r + dr, sc = c + dc;
        while (sr >= 0 && sr < 8 && sc >= 0 && sc < 8) {
          const sIdx = sr * 8 + sc;
          if (board[sIdx] === 0) {
            sr += dr; sc += dc;
            continue;
          }
          if (!isEnemy(board[sIdx], turn)) break; // O'z toshi yoki 9 to'xtatadi

          // Dushman toshi topildi! Undan keyingi barcha bo'sh kataklarga tushish mumkin
          const savedEnemy = board[sIdx];
          let lr = sr + dr, lc = sc + dc;
          const subMovesFromHere = [];
          const landingSquares = [];

          while (lr >= 0 && lr < 8 && lc >= 0 && lc < 8 && board[lr * 8 + lc] === 0) {
            landingSquares.push(lr * 8 + lc);
            lr += dr; lc += dc;
          }

          if (landingSquares.length > 0) {
            foundAny = true;
            board[sIdx] = 9;

            let anyContinuation = false;
            const tempSubMoves = [];

            for (const landIdx of landingSquares) {
              path.push(landIdx);
              captures.push(sIdx);
              const subList = [];
              const hasMore = findCaptureChains(board, landIdx, turn, true, path, captures, subList);
              if (hasMore) {
                anyContinuation = true;
                tempSubMoves.push(...subList);
              } else {
                subMovesFromHere.push({
                  path: path.slice(),
                  captures: captures.slice(),
                  becomesKing: true
                });
              }
              captures.pop();
              path.pop();
            }

            // Rus shashkasi qoidasi: agar davom ettirish mumkin bo'lsa, to'xtab qolish mumkin emas
            if (anyContinuation) outMoves.push(...tempSubMoves);
            else outMoves.push(...subMovesFromHere);

            board[sIdx] = savedEnemy;
          }
          break;
        }
      }
    }
    return foundAny;
  }

  function getLegalMoves(board, turn) {
    const captures = [];

    for (let i = 0; i < 64; i++) {
      if (!isSameColor(board[i], turn)) continue;
      const isKing = Math.abs(board[i]) === 2;
      const piece = board[i];
      board[i] = 0; // O'z katagini vaqtincha bo'shatamiz (damka aylanib qaytib kelmasligi uchun)
      findCaptureChains(board, i, turn, isKing, [i], [], captures);
      board[i] = piece;
    }

    // Urish majburiy!
    if (captures.length > 0) return captures;

    // Oddiy yurishlar
    const simpleMoves = [];
    const forwardDr = turn === 1 ? -1 : 1;

    for (let i = 0; i < 64; i++) {
      if (!isSameColor(board[i], turn)) continue;
      const r = Math.floor(i / 8), c = i % 8;
      const isKing = Math.abs(board[i]) === 2;

      if (!isKing) {
        for (const dc of [-1, 1]) {
          const nr = r + forwardDr, nc = c + dc;
          if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr * 8 + nc] === 0) {
            const promoted = (turn === 1 && nr === 0) || (turn === -1 && nr === 7);
            simpleMoves.push({
              path: [i, nr * 8 + nc],
              captures: [],
              becomesKing: promoted
            });
          }
        }
      } else {
        for (const [dr, dc] of DIRS) {
          let nr = r + dr, nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr * 8 + nc] === 0) {
            simpleMoves.push({
              path: [i, nr * 8 + nc],
              captures: [],
              becomesKing: true
            });
            nr += dr; nc += dc;
          }
        }
      }
    }
    return simpleMoves;
  }

  function applyMove(board, mv, turn) {
    const next = new Int8Array(board);
    const start = mv.path[0];
    const end = mv.path[mv.path.length - 1];
    const wasKing = Math.abs(next[start]) === 2;

    next[start] = 0;
    for (const capIdx of mv.captures) next[capIdx] = 0;
    next[end] = (wasKing || mv.becomesKing) ? (turn * 2) : turn;
    return next;
  }

  return {
    createInitialBoard,
    getLegalMoves,
    applyMove,
    idxToName,
    moveToText
  };
})();
