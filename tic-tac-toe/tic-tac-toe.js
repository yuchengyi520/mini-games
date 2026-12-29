(function () {
  'use strict';

  var boardEl = document.getElementById('board');
  var statusEl = document.getElementById('status');
  var winsEl = document.getElementById('wins');
  var drawsEl = document.getElementById('draws');
  var lossesEl = document.getElementById('losses');
  var diffBtns = document.querySelectorAll('.diff-btn');
  var newBtn = document.getElementById('newBtn');
  var overlay = document.getElementById('overlay');
  var ovKicker = document.getElementById('ovKicker');
  var ovTitle = document.getElementById('ovTitle');
  var ovText = document.getElementById('ovText');
  var startBtn = document.getElementById('startBtn');

  /* ---------- 常量 ---------- */

  var WIN_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];
  var RECORD_KEY = 'daily-mini-games:tic-tac-toe:record';
  var DIFF_KEY = 'daily-mini-games:tic-tac-toe:difficulty';
  var AI_DELAY = 420;
  var OVERLAY_DELAY = 520;

  var X_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 12 L36 36 M36 12 L12 36" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" /></svg>';
  var O_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="13" fill="none" stroke="currentColor" stroke-width="6" /></svg>';

  var DIFF_NAMES = { easy: '简单', normal: '普通', master: '大师' };

  /* ---------- 本地战绩与难度 ---------- */

  var record = { wins: 0, draws: 0, losses: 0 };
  try {
    var raw = localStorage.getItem(RECORD_KEY);
    if (raw) {
      var parts = raw.split(',');
      if (parts.length === 3) {
        record.wins = Math.max(0, parseInt(parts[0], 10) || 0);
        record.draws = Math.max(0, parseInt(parts[1], 10) || 0);
        record.losses = Math.max(0, parseInt(parts[2], 10) || 0);
      }
    }
  } catch (e) {}

  function saveRecord() {
    try {
      localStorage.setItem(RECORD_KEY, record.wins + ',' + record.draws + ',' + record.losses);
    } catch (e) {}
  }

  var difficulty = 'normal';
  try {
    var savedDiff = localStorage.getItem(DIFF_KEY);
    if (savedDiff === 'easy' || savedDiff === 'normal' || savedDiff === 'master') {
      difficulty = savedDiff;
    }
  } catch (e) {}

  /* ---------- 状态 ---------- */

  var cells = ['', '', '', '', '', '', '', '', ''];
  var cellEls = [];
  var phase = 'ready'; // ready | playing | over
  var turn = 'X';
  var result = null;
  var cursor = { r: 1, c: 1 };
  var aiTimer = null;
  var overlayTimer = null;
  var roundId = 0;

  /* ---------- 界面辅助 ---------- */

  function showOverlay(kicker, title, text, btnText) {
    ovKicker.textContent = kicker;
    ovTitle.textContent = title;
    ovText.textContent = text;
    startBtn.textContent = btnText;
    overlay.classList.remove('is-hidden');
  }

  function hideOverlay() {
    overlay.classList.add('is-hidden');
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function updateHud() {
    winsEl.textContent = String(record.wins);
    drawsEl.textContent = String(record.draws);
    lossesEl.textContent = String(record.losses);
  }

  function syncDiff() {
    Array.prototype.forEach.call(diffBtns, function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-level') === difficulty ? 'true' : 'false');
    });
  }

  function cellLabel(i, v) {
    var pos = '第 ' + (Math.floor(i / 3) + 1) + ' 行第 ' + (i % 3 + 1) + ' 列，';
    if (v === 'X') return pos + '你已落子 X';
    if (v === 'O') return pos + '电脑已落子 O';
    return pos + '空格';
  }

  function blurActive() {
    try {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    } catch (e) {}
  }

  /* ---------- 棋盘 ---------- */

  function buildBoard() {
    var frag = document.createDocumentFragment();
    cellEls = [];
    boardEl.innerHTML = '';
    for (var i = 0; i < 9; i++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell';
      btn.setAttribute('data-i', String(i));
      btn.setAttribute('aria-label', cellLabel(i, ''));
      frag.appendChild(btn);
      cellEls.push(btn);
    }
    boardEl.appendChild(frag);
  }

  function render() {
    for (var i = 0; i < 9; i++) {
      var el = cellEls[i];
      var v = cells[i];
      var cls = 'cell';
      if (v === 'X') cls += ' is-x';
      else if (v === 'O') cls += ' is-o';
      if (result && result.line && result.line.indexOf(i) !== -1) cls += ' is-win';
      el.className = cls;
      if (v === 'X') el.innerHTML = X_SVG;
      else if (v === 'O') el.innerHTML = O_SVG;
      else el.innerHTML = '';
      el.setAttribute('aria-label', cellLabel(i, v));
    }
  }

  function clearTimers() {
    if (aiTimer) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
    if (overlayTimer) {
      clearTimeout(overlayTimer);
      overlayTimer = null;
    }
  }

  function resetBoard() {
    clearTimers();
    roundId++;
    for (var i = 0; i < 9; i++) cells[i] = '';
    result = null;
    turn = 'X';
    cursor = { r: 1, c: 1 };
    boardEl.classList.remove('is-kb');
    render();
  }

  function resetToReady() {
    resetBoard();
    phase = 'ready';
    setStatus('你执 X 先手，点击任意格子落子');
    showOverlay('准备开始', '井字棋', '你执 X 先手，电脑执 O。率先把三个标记连成一线就获胜；下满九格仍无人连线则为平局。', '开始游戏');
  }

  function startRound() {
    resetBoard();
    phase = 'playing';
    hideOverlay();
    setStatus('轮到你落子（X）');
    updateHud();
  }

  /* ---------- 规则与 AI ---------- */

  function winnerOf(b) {
    for (var i = 0; i < WIN_LINES.length; i++) {
      var l = WIN_LINES[i];
      if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[1]] === b[l[2]]) return b[l[0]];
    }
    return null;
  }

  function boardFull(b) {
    for (var i = 0; i < 9; i++) {
      if (!b[i]) return false;
    }
    return true;
  }

  function checkEnd() {
    for (var i = 0; i < WIN_LINES.length; i++) {
      var l = WIN_LINES[i];
      if (cells[l[0]] && cells[l[0]] === cells[l[1]] && cells[l[1]] === cells[l[2]]) {
        return { winner: cells[l[0]], line: l };
      }
    }
    if (boardFull(cells)) return { winner: 'draw', line: null };
    return null;
  }

  function findWinningMove(mark) {
    for (var i = 0; i < 9; i++) {
      if (cells[i]) continue;
      cells[i] = mark;
      var w = winnerOf(cells);
      cells[i] = '';
      if (w === mark) return i;
    }
    return -1;
  }

  function randomFrom(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function minimax(b, mark, depth) {
    var w = winnerOf(b);
    if (w === 'O') return 10 - depth;
    if (w === 'X') return depth - 10;
    if (boardFull(b)) return 0;
    var isMax = mark === 'O';
    var best = isMax ? -100 : 100;
    for (var i = 0; i < 9; i++) {
      if (b[i]) continue;
      b[i] = mark;
      var sc = minimax(b, mark === 'O' ? 'X' : 'O', depth + 1);
      b[i] = '';
      if (isMax) {
        if (sc > best) best = sc;
      } else {
        if (sc < best) best = sc;
      }
    }
    return best;
  }

  function masterMove() {
    var bestScore = -100;
    var bestMoves = [];
    for (var i = 0; i < 9; i++) {
      if (cells[i]) continue;
      cells[i] = 'O';
      var sc = minimax(cells, 'X', 1);
      cells[i] = '';
      if (sc > bestScore) {
        bestScore = sc;
        bestMoves = [i];
      } else if (sc === bestScore) {
        bestMoves.push(i);
      }
    }
    return randomFrom(bestMoves);
  }

  function aiChoose() {
    var empties = [];
    for (var i = 0; i < 9; i++) {
      if (!cells[i]) empties.push(i);
    }
    if (!empties.length) return -1;

    if (difficulty === 'easy') {
      var winEasy = findWinningMove('O');
      if (winEasy >= 0) return winEasy;
      return randomFrom(empties);
    }

    if (difficulty === 'normal') {
      var winNormal = findWinningMove('O');
      if (winNormal >= 0) return winNormal;
      var blockNormal = findWinningMove('X');
      if (blockNormal >= 0) return blockNormal;
      if (!cells[4]) return 4;
      var corners = [];
      for (var c = 0; c < 9; c++) {
        if ((c === 0 || c === 2 || c === 6 || c === 8) && !cells[c]) corners.push(c);
      }
      if (corners.length) return randomFrom(corners);
      return randomFrom(empties);
    }

    return masterMove();
  }

  /* ---------- 对局流程 ---------- */

  function finishRound(end) {
    phase = 'over';
    result = end;
    clearTimers();
    render();

    var kicker, title, text;
    if (end.winner === 'X') {
      record.wins++;
      kicker = '你赢了';
      title = '三子连线！';
      text = '漂亮的一局，你在' + DIFF_NAMES[difficulty] + '难度下战胜了电脑。按 R 也可以快速再来一局。';
      setStatus('你赢了！三子连线');
    } else if (end.winner === 'O') {
      record.losses++;
      kicker = '电脑赢了';
      title = '惜败一局';
      text = '电脑先连成一线。换个思路，再挑战一次吧。按 R 也可以快速再来一局。';
      setStatus('电脑赢了，再来一局吧');
    } else {
      record.draws++;
      kicker = '平局';
      title = '势均力敌';
      text = '九个格子都下满了，谁也没能连成一线。按 R 也可以快速再来一局。';
      setStatus('平局，势均力敌');
    }

    saveRecord();
    updateHud();
    blurActive();

    var myRound = roundId;
    overlayTimer = window.setTimeout(function () {
      overlayTimer = null;
      if (roundId !== myRound) return;
      showOverlay(kicker, title, text, '再来一局');
    }, OVERLAY_DELAY);
  }

  function place(index, mark) {
    cells[index] = mark;
    render();
    var end = checkEnd();
    if (end) {
      finishRound(end);
      return true;
    }
    return false;
  }

  function playerMove(index) {
    if (phase === 'ready') startRound();
    if (phase !== 'playing' || turn !== 'X' || cells[index]) return;

    if (place(index, 'X')) return;

    turn = 'O';
    setStatus('电脑思考中…');
    var myRound = roundId;
    aiTimer = window.setTimeout(function () {
      aiTimer = null;
      if (phase !== 'playing' || turn !== 'O' || roundId !== myRound) return;
      var move = aiChoose();
      if (move < 0) return;
      if (place(move, 'O')) return;
      turn = 'X';
      setStatus('轮到你落子（X）');
    }, AI_DELAY);
  }

  /* ---------- 键盘光标 ---------- */

  function focusCursor() {
    var el = cellEls[cursor.r * 3 + cursor.c];
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
    } catch (e) {
      try {
        el.focus();
      } catch (e2) {}
    }
  }

  function moveCursor(dr, dc) {
    if (phase !== 'playing') return;
    cursor.r = Math.max(0, Math.min(2, cursor.r + dr));
    cursor.c = Math.max(0, Math.min(2, cursor.c + dc));
    boardEl.classList.add('is-kb');
    focusCursor();
  }

  /* ---------- 输入 ---------- */

  boardEl.addEventListener('focusin', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var btn = t.closest('.cell');
    if (!btn) return;
    var i = parseInt(btn.getAttribute('data-i'), 10);
    if (isNaN(i)) return;
    cursor.r = Math.floor(i / 3);
    cursor.c = i % 3;
  });

  boardEl.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var btn = t.closest('.cell');
    if (!btn || !boardEl.contains(btn)) return;
    var i = parseInt(btn.getAttribute('data-i'), 10);
    if (isNaN(i)) return;
    cursor.r = Math.floor(i / 3);
    cursor.c = i % 3;
    if (phase !== 'playing') return;
    playerMove(i);
  });

  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key;
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    var interactive = tag === 'BUTTON' || tag === 'A';

    if (k === 'ArrowUp' || k === 'w' || k === 'W') {
      e.preventDefault();
      moveCursor(-1, 0);
    } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
      e.preventDefault();
      moveCursor(1, 0);
    } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
      e.preventDefault();
      moveCursor(0, -1);
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
      e.preventDefault();
      moveCursor(0, 1);
    } else if (k === 'r' || k === 'R') {
      e.preventDefault();
      startRound();
    } else if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
      if (interactive) return;
      e.preventDefault();
      if (phase === 'playing') {
        playerMove(cursor.r * 3 + cursor.c);
      } else if (phase === 'ready' || phase === 'over') {
        startRound();
      }
    }
  });

  startBtn.addEventListener('click', function (e) {
    if (e && e.detail > 0) {
      try {
        startBtn.blur();
      } catch (err) {}
    }
    if (phase === 'ready' || phase === 'over') startRound();
  });

  newBtn.addEventListener('click', function (e) {
    if (e && e.detail > 0) {
      try {
        newBtn.blur();
      } catch (err) {}
    }
    startRound();
  });

  Array.prototype.forEach.call(diffBtns, function (btn) {
    btn.addEventListener('click', function (e) {
      var lv = btn.getAttribute('data-level');
      if (!lv || lv === difficulty) return;
      difficulty = lv;
      try {
        localStorage.setItem(DIFF_KEY, difficulty);
      } catch (err) {}
      syncDiff();
      startRound();
      setStatus('已切换为' + DIFF_NAMES[difficulty] + '难度 · 轮到你落子（X）');
      if (e && e.detail > 0) {
        try {
          btn.blur();
        } catch (err) {}
      }
    });
  });

  /* ---------- 初始化 ---------- */

  buildBoard();
  syncDiff();
  updateHud();
  resetToReady();
})();
