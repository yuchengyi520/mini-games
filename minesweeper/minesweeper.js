(function () {
  'use strict';

  var board = document.getElementById('board');
  var minesLeftEl = document.getElementById('minesLeft');
  var timeEl = document.getElementById('time');
  var bestEl = document.getElementById('best');
  var progressEl = document.getElementById('progressText');
  var flagBtn = document.getElementById('flagBtn');
  var newBtn = document.getElementById('newBtn');
  var overlay = document.getElementById('overlay');
  var ovKicker = document.getElementById('ovKicker');
  var ovTitle = document.getElementById('ovTitle');
  var ovText = document.getElementById('ovText');
  var startBtn = document.getElementById('startBtn');

  /* ---------- 常量 ---------- */

  var SIZE = 9;
  var TOTAL = SIZE * SIZE;
  var MINES = 10;
  var SAFE_TOTAL = TOTAL - MINES;
  var BEST_KEY = 'daily-mini-games:minesweeper:best';
  var LONG_PRESS_MS = 420;

  var FLAG_SVG = '<svg class="flag-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.2v18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M8.2 4.2h10.2l-3.1 4.1 3.1 4.1H8.2z" fill="currentColor"/><path d="M4.2 21.2h7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  var MINE_SVG = '<svg class="mine-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="currentColor"/><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.6v4.2M12 17.2v4.2M2.6 12h4.2M17.2 12h4.2M5.4 5.4l3 3M15.6 15.6l3 3M18.6 5.4l-3 3M8.4 15.6l-3 3"/></g></svg>';

  /* ---------- 状态 ---------- */

  var best = null;
  try {
    var raw = localStorage.getItem(BEST_KEY);
    if (raw !== null) {
      var parsed = parseInt(raw, 10);
      if (isFinite(parsed) && parsed > 0) best = parsed;
    }
  } catch (e) {
    best = null;
  }

  var mine = [];
  var adj = [];
  var open = [];
  var flag = [];
  var cellEls = [];
  var minesPlaced = false;
  var flagsCount = 0;
  var revealedCount = 0;
  var phase = 'ready'; // ready | playing | won | over
  var flagMode = false;
  var cursor = { r: 4, c: 4 };
  var startTime = 0;
  var elapsed = 0;
  var timerId = null;
  var overlayTimer = null;
  var newRecord = false;

  /* ---------- 工具 ---------- */

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec));
    return pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60);
  }

  function cellLabel(i, suffix) {
    return '第 ' + (Math.floor(i / SIZE) + 1) + ' 行第 ' + (i % SIZE + 1) + ' 列，' + suffix;
  }

  function forEachNeighbor(i, fn) {
    var r = Math.floor(i / SIZE);
    var c = i % SIZE;
    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        var nr = r + dr;
        var nc = c + dc;
        if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) continue;
        fn(nr * SIZE + nc);
      }
    }
  }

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

  function updateHud() {
    minesLeftEl.textContent = String(MINES - flagsCount);
    timeEl.textContent = fmt(elapsed);
    bestEl.textContent = best === null ? '—' : fmt(best);
    progressEl.textContent = '已翻开 ' + revealedCount + ' / ' + SAFE_TOTAL;
  }

  function syncFlagBtn() {
    flagBtn.setAttribute('aria-pressed', flagMode ? 'true' : 'false');
    flagBtn.textContent = '插旗模式：' + (flagMode ? '开' : '关');
    flagBtn.disabled = phase !== 'playing';
  }

  /* ---------- 棋盘构建与重置 ---------- */

  function buildBoard() {
    var frag = document.createDocumentFragment();
    cellEls = [];
    board.innerHTML = '';
    for (var i = 0; i < TOTAL; i++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell';
      btn.setAttribute('data-i', String(i));
      btn.setAttribute('aria-label', cellLabel(i, '未翻开'));
      frag.appendChild(btn);
      cellEls.push(btn);
    }
    board.appendChild(frag);
  }

  function resetState() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    if (overlayTimer) {
      clearTimeout(overlayTimer);
      overlayTimer = null;
    }
    mine = [];
    adj = [];
    open = [];
    flag = [];
    for (var i = 0; i < TOTAL; i++) {
      mine.push(false);
      adj.push(0);
      open.push(false);
      flag.push(false);
    }
    minesPlaced = false;
    flagsCount = 0;
    revealedCount = 0;
    elapsed = 0;
    startTime = 0;
    newRecord = false;
    flagMode = false;
    cursor = { r: Math.floor(SIZE / 2), c: Math.floor(SIZE / 2) };
    for (var j = 0; j < TOTAL; j++) {
      var el = cellEls[j];
      el.className = 'cell';
      el.innerHTML = '';
      el.removeAttribute('data-num');
      el.setAttribute('aria-label', cellLabel(j, '未翻开'));
    }
    board.classList.remove('is-kb');
    updateHud();
  }

  function resetToReady() {
    resetState();
    phase = 'ready';
    syncFlagBtn();
    showOverlay('准备开始', '扫雷', '9×9 棋盘里藏着 10 颗地雷。翻开所有安全格即可获胜，第一次翻开会保护你点的格子及周围 8 格。', '开始游戏');
  }

  function startGame() {
    resetState();
    phase = 'playing';
    syncFlagBtn();
    hideOverlay();
    updateHud();
    focusCursor();
  }

  /* ---------- 计时 ---------- */

  function tick() {
    if (phase !== 'playing') return;
    elapsed = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
    timeEl.textContent = fmt(elapsed);
  }

  function ensureTimer() {
    if (minesPlaced && startTime) return;
    minesPlaced = true;
    startTime = Date.now();
    if (timerId) clearInterval(timerId);
    timerId = window.setInterval(tick, 250);
  }

  function finishTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    if (startTime) elapsed = Math.max(1, Math.floor((Date.now() - startTime) / 1000));
    timeEl.textContent = fmt(elapsed);
  }

  /* ---------- 布雷 ---------- */

  function placeMines(safeIdx) {
    var safe = {};
    safe[safeIdx] = true;
    forEachNeighbor(safeIdx, function (n) {
      safe[n] = true;
    });
    var pool = [];
    for (var i = 0; i < TOTAL; i++) {
      if (!safe[i]) pool.push(i);
    }
    for (var k = pool.length - 1; k > 0; k--) {
      var j = Math.floor(Math.random() * (k + 1));
      var tmp = pool[k];
      pool[k] = pool[j];
      pool[j] = tmp;
    }
    for (var m = 0; m < MINES && m < pool.length; m++) {
      mine[pool[m]] = true;
    }
    for (var idx = 0; idx < TOTAL; idx++) {
      if (mine[idx]) continue;
      var cnt = 0;
      forEachNeighbor(idx, function (n) {
        if (mine[n]) cnt++;
      });
      adj[idx] = cnt;
    }
  }

  /* ---------- 渲染单元格 ---------- */

  function paintOpen(i) {
    var el = cellEls[i];
    var n = adj[i];
    el.className = 'cell is-open';
    el.removeAttribute('data-num');
    if (n > 0) {
      el.setAttribute('data-num', String(n));
      el.innerHTML = '<span class="num">' + n + '</span>';
      el.setAttribute('aria-label', cellLabel(i, '已翻开，周围 ' + n + ' 颗雷'));
    } else {
      el.innerHTML = '';
      el.setAttribute('aria-label', cellLabel(i, '已翻开，空白'));
    }
  }

  function paintFlag(i) {
    var el = cellEls[i];
    if (flag[i]) {
      el.className = 'cell is-flagged';
      el.innerHTML = FLAG_SVG;
      el.setAttribute('aria-label', cellLabel(i, '已插旗'));
    } else {
      el.className = 'cell';
      el.innerHTML = '';
      el.setAttribute('aria-label', cellLabel(i, '未翻开'));
    }
  }

  /* ---------- 游戏操作 ---------- */

  function reveal(i) {
    if (phase !== 'playing') return;
    if (open[i] || flag[i]) return;
    if (!minesPlaced) {
      placeMines(i);
      ensureTimer();
    }
    if (mine[i]) {
      open[i] = true;
      lose(i);
      return;
    }
    var stack = [i];
    while (stack.length) {
      var cur = stack.pop();
      if (open[cur] || flag[cur]) continue;
      open[cur] = true;
      revealedCount++;
      paintOpen(cur);
      if (adj[cur] === 0) {
        forEachNeighbor(cur, function (n) {
          if (!open[n] && !flag[n]) stack.push(n);
        });
      }
    }
    updateHud();
    if (revealedCount === SAFE_TOTAL) win();
  }

  function toggleFlag(i) {
    if (phase !== 'playing' || open[i]) return;
    if (flag[i]) {
      flag[i] = false;
      flagsCount--;
    } else {
      flag[i] = true;
      flagsCount++;
    }
    paintFlag(i);
    updateHud();
  }

  function lose(clicked) {
    phase = 'over';
    finishTimer();
    for (var i = 0; i < TOTAL; i++) {
      var el = cellEls[i];
      if (mine[i]) {
        if (i === clicked) {
          el.className = 'cell is-open is-exploded';
          el.innerHTML = MINE_SVG;
          el.removeAttribute('data-num');
          el.setAttribute('aria-label', cellLabel(i, '地雷'));
        } else if (!flag[i]) {
          el.className = 'cell is-open is-mine-reveal';
          el.innerHTML = MINE_SVG;
          el.removeAttribute('data-num');
          el.setAttribute('aria-label', cellLabel(i, '地雷'));
        }
      } else if (flag[i]) {
        el.className = 'cell is-wrong';
        el.innerHTML = '<span class="wrong-mark">✕</span>';
        el.setAttribute('aria-label', cellLabel(i, '插错旗帜'));
      }
    }
    syncFlagBtn();
    updateHud();
    blurActive();
    overlayTimer = window.setTimeout(function () {
      overlayTimer = null;
      showOverlay('踩到地雷', '游戏结束', '已翻开 ' + revealedCount + ' / ' + SAFE_TOTAL + ' 格，用时 ' + fmt(elapsed) + '。别灰心，再试一次吧。', '再来一局');
    }, 480);
  }

  function win() {
    phase = 'won';
    finishTimer();
    for (var i = 0; i < TOTAL; i++) {
      if (mine[i] && !flag[i]) {
        flag[i] = true;
        flagsCount++;
        cellEls[i].className = 'cell is-flagged is-auto-flag';
        cellEls[i].innerHTML = FLAG_SVG;
        cellEls[i].setAttribute('aria-label', cellLabel(i, '地雷，已标记'));
      }
    }
    newRecord = best === null || elapsed < best;
    if (newRecord) {
      best = elapsed;
      try {
        localStorage.setItem(BEST_KEY, String(best));
      } catch (e) {}
    }
    syncFlagBtn();
    updateHud();
    blurActive();
    var msg = newRecord
      ? '用时 ' + fmt(elapsed) + '，刷新了最佳成绩！'
      : '用时 ' + fmt(elapsed) + '，最佳成绩 ' + fmt(best) + '。';
    overlayTimer = window.setTimeout(function () {
      overlayTimer = null;
      showOverlay('扫雷成功', '全部排除！', msg + ' 按 R 也可以快速开始新的一局。', '再来一局');
    }, 480);
  }

  function blurActive() {
    try {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    } catch (e) {}
  }

  /* ---------- 键盘光标 ---------- */

  function focusCursor() {
    var el = cellEls[cursor.r * SIZE + cursor.c];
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
    cursor.r = Math.max(0, Math.min(SIZE - 1, cursor.r + dr));
    cursor.c = Math.max(0, Math.min(SIZE - 1, cursor.c + dc));
    board.classList.add('is-kb');
    focusCursor();
  }

  /* ---------- 输入 ---------- */

  var pressTimer = null;
  var pressInfo = null;
  var suppressUntil = 0;
  var lastLongPressAt = 0;

  function cancelPress() {
    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
    if (pressInfo && pressInfo.longFired) {
      // 只吞掉长按抬手后紧随的那一次合成 click
      suppressUntil = Date.now() + 350;
    }
    pressInfo = null;
  }

  function cellFromEvent(e) {
    var t = e.target;
    if (!t || !t.closest) return null;
    var btn = t.closest('.cell');
    if (!btn || !board.contains(btn)) return null;
    return btn;
  }

  board.addEventListener('focusin', function (e) {
    var btn = cellFromEvent(e);
    if (!btn) return;
    var i = parseInt(btn.getAttribute('data-i'), 10);
    if (isNaN(i)) return;
    cursor.r = Math.floor(i / SIZE);
    cursor.c = i % SIZE;
  });

  board.addEventListener('click', function (e) {
    if (Date.now() < suppressUntil) {
      suppressUntil = 0;
      return;
    }
    var btn = cellFromEvent(e);
    if (!btn) return;
    var i = parseInt(btn.getAttribute('data-i'), 10);
    if (isNaN(i)) return;
    cursor.r = Math.floor(i / SIZE);
    cursor.c = i % SIZE;
    if (phase !== 'playing') return;
    if (flagMode) toggleFlag(i);
    else reveal(i);
  });

  board.addEventListener('pointerdown', function (e) {
    board.classList.remove('is-kb');
    if (e.pointerType === 'mouse') return; // 鼠标右键单独处理
    var btn = cellFromEvent(e);
    if (!btn) return;
    var i = parseInt(btn.getAttribute('data-i'), 10);
    if (isNaN(i)) return;
    cancelPress();
    pressInfo = { i: i, x: e.clientX, y: e.clientY };
    pressTimer = window.setTimeout(function () {
      pressTimer = null;
      var info = pressInfo;
      if (!info || phase !== 'playing') return;
      info.longFired = true;
      lastLongPressAt = Date.now();
      cursor.r = Math.floor(info.i / SIZE);
      cursor.c = info.i % SIZE;
      toggleFlag(info.i);
    }, LONG_PRESS_MS);
  });

  board.addEventListener('pointermove', function (e) {
    if (!pressInfo) return;
    if (Math.abs(e.clientX - pressInfo.x) > 10 || Math.abs(e.clientY - pressInfo.y) > 10) cancelPress();
  });
  board.addEventListener('pointerup', cancelPress);
  board.addEventListener('pointercancel', cancelPress);
  board.addEventListener('pointerleave', cancelPress);

  board.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    if (Date.now() - lastLongPressAt < 800) return;
    var btn = cellFromEvent(e);
    if (!btn) return;
    var i = parseInt(btn.getAttribute('data-i'), 10);
    if (isNaN(i) || phase !== 'playing') return;
    cursor.r = Math.floor(i / SIZE);
    cursor.c = i % SIZE;
    toggleFlag(i);
  });

  document.addEventListener('keydown', function (e) {
    var k = e.key;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var tag = e.target && e.target.tagName;
    var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    var interactive = typing || tag === 'BUTTON' || tag === 'A';

    if (!typing) {
      if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        e.preventDefault();
        moveCursor(-1, 0);
        return;
      }
      if (k === 'ArrowDown' || k === 's' || k === 'S') {
        e.preventDefault();
        moveCursor(1, 0);
        return;
      }
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        e.preventDefault();
        moveCursor(0, -1);
        return;
      }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        e.preventDefault();
        moveCursor(0, 1);
        return;
      }
      if (k === 'f' || k === 'F') {
        if (phase !== 'playing') return;
        e.preventDefault();
        toggleFlag(cursor.r * SIZE + cursor.c);
        return;
      }
      if (k === 'r' || k === 'R') {
        e.preventDefault();
        startGame();
        return;
      }
    }

    if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
      if (interactive) return; // 聚焦按钮（含格子）时交给原生点击
      e.preventDefault();
      if (phase === 'playing') {
        var ci = cursor.r * SIZE + cursor.c;
        if (flagMode) toggleFlag(ci);
        else reveal(ci);
      } else if (phase === 'ready' || phase === 'over' || phase === 'won') {
        startGame();
      }
    }
  });

  startBtn.addEventListener('click', function () {
    try {
      startBtn.blur();
    } catch (e) {}
    if (phase === 'ready' || phase === 'over' || phase === 'won') startGame();
  });

  newBtn.addEventListener('click', function () {
    startGame();
  });

  flagBtn.addEventListener('click', function () {
    if (phase !== 'playing') return;
    flagMode = !flagMode;
    syncFlagBtn();
  });

  /* ---------- 初始化 ---------- */

  buildBoard();
  resetToReady();
})();
