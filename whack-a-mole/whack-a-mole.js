(function () {
  'use strict';

  var boardEl = document.getElementById('board');
  var scoreEl = document.getElementById('score');
  var bestEl = document.getElementById('best');
  var timeEl = document.getElementById('time');
  var timeFill = document.getElementById('timeFill');
  var comboEl = document.getElementById('comboText');
  var statsEl = document.getElementById('statsText');
  var overlay = document.getElementById('overlay');
  var ovKicker = document.getElementById('ovKicker');
  var ovTitle = document.getElementById('ovTitle');
  var ovText = document.getElementById('ovText');
  var startBtn = document.getElementById('startBtn');
  var pauseBtn = document.getElementById('pauseBtn');
  var restartBtn = document.getElementById('restartBtn');

  /* ---------- 常量 ---------- */

  var DURATION = 30000;
  var HOLES = 9;
  var BEST_KEY = 'daily-mini-games:whack-a-mole:best';
  var OVERLAY_DELAY = 420;

  var MOLE_SVG = '<svg viewBox="0 0 100 110" aria-hidden="true">' +
    '<circle cx="27" cy="34" r="11" fill="#a97c55" />' +
    '<circle cx="73" cy="34" r="11" fill="#a97c55" />' +
    '<path d="M16 110 C16 74 24 52 36 40 C42 34 46 30 50 30 C54 30 58 34 64 40 C76 52 84 74 84 110 Z" fill="#c79a72" />' +
    '<ellipse cx="50" cy="86" rx="21" ry="22" fill="#f6e2d2" />' +
    '<ellipse cx="50" cy="60" rx="21" ry="16" fill="#f2d5bd" />' +
    '<circle cx="40" cy="49" r="4.6" fill="#15211c" />' +
    '<circle cx="60" cy="49" r="4.6" fill="#15211c" />' +
    '<circle cx="41.6" cy="47.4" r="1.5" fill="#ffffff" />' +
    '<circle cx="61.6" cy="47.4" r="1.5" fill="#ffffff" />' +
    '<ellipse cx="30" cy="58" rx="5" ry="3.2" fill="#e4603a" opacity="0.32" />' +
    '<ellipse cx="70" cy="58" rx="5" ry="3.2" fill="#e4603a" opacity="0.32" />' +
    '<ellipse cx="50" cy="56" rx="6" ry="4.8" fill="#e4603a" />' +
    '<ellipse cx="48.4" cy="54.4" rx="1.7" ry="1.2" fill="#ffb69e" />' +
    '<path d="M50 61 V65" fill="none" stroke="#8a5f3f" stroke-width="1.8" stroke-linecap="round" />' +
    '<rect x="45.5" y="65" width="9" height="8" rx="2.2" fill="#ffffff" stroke="#e8d6c6" stroke-width="1" />' +
    '<path d="M50 65 V73" fill="none" stroke="#e8d6c6" stroke-width="1" />' +
    '<path d="M34 58 L21 56 M34 63 L22 65 M66 58 L79 56 M66 63 L78 65" fill="none" stroke="#13201b" stroke-width="1.6" stroke-linecap="round" opacity="0.5" />' +
    '<ellipse cx="30" cy="82" rx="9" ry="6.5" fill="#b08560" />' +
    '<ellipse cx="70" cy="82" rx="9" ry="6.5" fill="#b08560" />' +
    '</svg>';

  var HOLE_HTML = '<span class="mole" aria-hidden="true">' + MOLE_SVG + '</span>' +
    '<span class="hole-pit" aria-hidden="true"></span>' +
    '<span class="pop" aria-hidden="true"></span>';

  /* ---------- 状态 ---------- */

  var best = 0;
  try {
    var parsed = parseInt(localStorage.getItem(BEST_KEY) || '0', 10);
    if (isFinite(parsed) && parsed > 0) best = parsed;
  } catch (e) {
    best = 0;
  }

  var holeEls = [];
  var moles = [];
  var phase = 'ready'; // ready | playing | paused | over
  var score = 0;
  var combo = 0;
  var maxCombo = 0;
  var hits = 0;
  var misses = 0;
  var elapsed = 0;
  var nextSpawnAt = 350;
  var lastHole = -1;
  var lastFrame = 0;
  var newRecord = false;
  var rafId = null;
  var overlayTimer = null;
  var roundId = 0;
  var cursor = { r: 1, c: 1 };

  var lastSec = -1;
  var lastLow = null;
  var lastPct = -1;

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

  function holeLabel(i, hasMole) {
    return '第 ' + (Math.floor(i / 3) + 1) + ' 行第 ' + (i % 3 + 1) + ' 列洞口，' + (hasMole ? '地鼠出现' : '空');
  }

  function blurActive() {
    try {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    } catch (e) {}
  }

  function buildBoard() {
    var frag = document.createDocumentFragment();
    holeEls = [];
    boardEl.innerHTML = '';
    for (var i = 0; i < HOLES; i++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hole';
      btn.setAttribute('data-hole', String(i));
      btn.setAttribute('aria-label', holeLabel(i, false));
      btn.innerHTML = HOLE_HTML;
      frag.appendChild(btn);
      holeEls.push(btn);
    }
    boardEl.appendChild(frag);
  }

  function updateStats() {
    comboEl.textContent = '连击 ×' + combo;
    if (combo >= 2) comboEl.classList.add('is-hot');
    else comboEl.classList.remove('is-hot');
    statsEl.textContent = '命中 ' + hits + ' · 漏掉 ' + misses;
  }

  function updateTimeUi() {
    var timeLeft = Math.max(0, DURATION - elapsed);
    var sec = Math.ceil(timeLeft / 1000);
    if (sec !== lastSec) {
      lastSec = sec;
      timeEl.textContent = sec + 's';
    }
    var low = timeLeft <= 10000;
    if (low !== lastLow) {
      lastLow = low;
      timeFill.classList.toggle('is-low', low);
    }
    var pct = Math.round((timeLeft / DURATION) * 1000) / 10;
    if (pct !== lastPct) {
      lastPct = pct;
      timeFill.style.width = pct + '%';
    }
  }

  function addScore(points) {
    score += points;
    if (score > best) {
      best = score;
      newRecord = true;
      try {
        localStorage.setItem(BEST_KEY, String(best));
      } catch (e) {}
    }
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
  }

  /* ---------- 地鼠显示 ---------- */

  function showMole(hole) {
    var el = holeEls[hole];
    if (!el) return;
    el.classList.remove('is-hit', 'is-empty');
    el.classList.add('is-up');
    el.setAttribute('aria-label', holeLabel(hole, true));
  }

  function hideMole(hole, hit) {
    var el = holeEls[hole];
    if (!el) return;
    el.classList.remove('is-up');
    if (hit) el.classList.add('is-hit');
    el.setAttribute('aria-label', holeLabel(hole, false));
  }

  function clearHoles() {
    for (var i = 0; i < HOLES; i++) {
      var el = holeEls[i];
      if (!el) continue;
      el.classList.remove('is-up', 'is-hit', 'is-empty');
      var pop = el.querySelector('.pop');
      if (pop) pop.classList.remove('is-show');
      el.setAttribute('aria-label', holeLabel(i, false));
    }
    moles = [];
    lastHole = -1;
  }

  /* ---------- 状态切换 ---------- */

  function clearOverlayTimer() {
    if (overlayTimer) {
      clearTimeout(overlayTimer);
      overlayTimer = null;
    }
  }

  function resetState() {
    clearOverlayTimer();
    roundId++;
    clearHoles();
    score = 0;
    combo = 0;
    maxCombo = 0;
    hits = 0;
    misses = 0;
    elapsed = 0;
    nextSpawnAt = 350;
    lastFrame = 0;
    newRecord = false;
    lastSec = -1;
    lastLow = null;
    lastPct = -1;
    scoreEl.textContent = '0';
    bestEl.textContent = String(best);
    updateStats();
    updateTimeUi();
  }

  function resetToReady() {
    resetState();
    phase = 'ready';
    pauseBtn.textContent = '暂停';
    pauseBtn.disabled = true;
    boardEl.classList.remove('is-kb');
    showOverlay('准备开始', '打地鼠', '30 秒内敲中尽量多的地鼠！连击越高单次得分越多，地鼠会越跑越快，最后 10 秒还会同时冒出两只。', '开始游戏');
  }

  function startGame() {
    resetState();
    phase = 'playing';
    pauseBtn.textContent = '暂停';
    pauseBtn.disabled = false;
    hideOverlay();
    lastFrame = performance.now();
  }

  function pause() {
    if (phase !== 'playing') return;
    phase = 'paused';
    pauseBtn.textContent = '继续';
    showOverlay('已暂停', '休息一下', '按 P 键或点击下方按钮继续游戏。', '继续游戏');
  }

  function resume() {
    if (phase !== 'paused') return;
    phase = 'playing';
    lastFrame = performance.now();
    pauseBtn.textContent = '暂停';
    hideOverlay();
  }

  function togglePause() {
    if (phase === 'playing') pause();
    else if (phase === 'paused') resume();
  }

  function endGame() {
    phase = 'over';
    clearOverlayTimer();
    for (var i = 0; i < moles.length; i++) hideMole(moles[i].hole, false);
    moles = [];
    elapsed = DURATION;
    updateTimeUi();
    pauseBtn.textContent = '暂停';
    pauseBtn.disabled = true;
    blurActive();
    var msg = newRecord
      ? '刷新了个人最高分！共命中 ' + hits + ' 只，最高连击 ×' + maxCombo + '。按 R 也可以快速重开。'
      : '共命中 ' + hits + ' 只，漏掉 ' + misses + ' 只，最高连击 ×' + maxCombo + '。最高分 ' + best + ' 分。';
    var myRound = roundId;
    overlayTimer = window.setTimeout(function () {
      overlayTimer = null;
      if (roundId !== myRound) return;
      showOverlay('时间到', '得分 ' + score, msg, '再来一局');
    }, OVERLAY_DELAY);
  }

  /* ---------- 生成与敲击 ---------- */

  function spawnMole(timeLeft, maxActive) {
    var used = {};
    for (var i = 0; i < moles.length; i++) used[moles[i].hole] = true;
    var candidates = [];
    for (var h = 0; h < HOLES; h++) {
      if (!used[h]) candidates.push(h);
    }
    if (candidates.length > 1 && lastHole >= 0) {
      var filtered = [];
      for (var k = 0; k < candidates.length; k++) {
        if (candidates[k] !== lastHole) filtered.push(candidates[k]);
      }
      candidates = filtered;
    }
    if (!candidates.length) return;

    var hole = candidates[Math.floor(Math.random() * candidates.length)];
    var progress = 1 - timeLeft / DURATION;
    if (progress < 0) progress = 0;
    if (progress > 1) progress = 1;
    var life = Math.max(520, Math.round(880 - 360 * progress));

    moles.push({ hole: hole, born: elapsed, life: life });
    lastHole = hole;
    showMole(hole);

    if (moles.length < maxActive) {
      nextSpawnAt = elapsed + 200 + Math.random() * 140;
    } else {
      nextSpawnAt = elapsed + life + Math.round(160 - 110 * progress);
    }
  }

  function stepMoles() {
    for (var i = moles.length - 1; i >= 0; i--) {
      var m = moles[i];
      if (elapsed - m.born >= m.life) {
        moles.splice(i, 1);
        misses++;
        combo = 0;
        hideMole(m.hole, false);
        updateStats();
      }
    }
    if (elapsed >= DURATION - 60) return;
    var timeLeft = DURATION - elapsed;
    var maxActive = timeLeft <= 10000 ? 2 : 1;
    if (elapsed >= nextSpawnAt && moles.length < maxActive) {
      spawnMole(timeLeft, maxActive);
    }
  }

  function whack(hole) {
    if (phase !== 'playing') return;
    var idx = -1;
    for (var i = 0; i < moles.length; i++) {
      if (moles[i].hole === hole) {
        idx = i;
        break;
      }
    }
    var el = holeEls[hole];
    if (idx < 0) {
      if (el) {
        el.classList.remove('is-empty');
        void el.offsetWidth;
        el.classList.add('is-empty');
      }
      return;
    }

    moles.splice(idx, 1);
    hits++;
    combo++;
    if (combo > maxCombo) maxCombo = combo;
    var gain = 10 + Math.min(combo - 1, 5) * 2;
    addScore(gain);
    hideMole(hole, true);
    if (el) {
      var pop = el.querySelector('.pop');
      if (pop) {
        pop.textContent = '+' + gain;
        pop.classList.remove('is-show');
        void pop.offsetWidth;
        pop.classList.add('is-show');
      }
    }
    updateStats();
  }

  /* ---------- 主循环 ---------- */

  function frame(now) {
    if (phase === 'playing') {
      if (!lastFrame) lastFrame = now;
      var dt = now - lastFrame;
      lastFrame = now;
      if (dt < 0) dt = 0;
      if (dt > 250) dt = 250;
      elapsed = Math.min(DURATION, elapsed + dt);
      updateTimeUi();
      stepMoles();
      if (elapsed >= DURATION) endGame();
    }
    rafId = window.requestAnimationFrame(frame);
  }

  function startLoop() {
    if (rafId === null) rafId = window.requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  /* ---------- 键盘 ---------- */

  function focusHole(i) {
    var el = holeEls[i];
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
    focusHole(cursor.r * 3 + cursor.c);
  }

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
    } else if (k === 'p' || k === 'P' || k === 'Escape') {
      if (phase === 'playing' || phase === 'paused') {
        e.preventDefault();
        togglePause();
      }
    } else if (k === 'r' || k === 'R') {
      e.preventDefault();
      startGame();
    } else if (k.length === 1 && k >= '1' && k <= '9') {
      if (phase === 'playing') {
        e.preventDefault();
        whack(parseInt(k, 10) - 1);
      }
    } else if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
      if (interactive) return;
      e.preventDefault();
      if (phase === 'playing') {
        whack(cursor.r * 3 + cursor.c);
      } else if (phase === 'paused') {
        resume();
      } else {
        startGame();
      }
    }
  });

  /* ---------- 点击 / 触屏 ---------- */

  boardEl.addEventListener('focusin', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var btn = t.closest('.hole');
    if (!btn) return;
    var i = parseInt(btn.getAttribute('data-hole'), 10);
    if (isNaN(i)) return;
    cursor.r = Math.floor(i / 3);
    cursor.c = i % 3;
  });

  boardEl.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var btn = t.closest('.hole');
    if (!btn || !boardEl.contains(btn)) return;
    var i = parseInt(btn.getAttribute('data-hole'), 10);
    if (isNaN(i)) return;
    cursor.r = Math.floor(i / 3);
    cursor.c = i % 3;
    if (phase !== 'playing') return;
    whack(i);
  });

  boardEl.addEventListener('animationend', function (e) {
    var t = e.target;
    if (t && t.classList && t.classList.contains('hole') && t.classList.contains('is-empty')) {
      t.classList.remove('is-empty');
    }
  });

  /* ---------- 按钮 ---------- */

  function blurIfPointer(e, btn) {
    if (e && e.detail > 0) {
      try {
        btn.blur();
      } catch (err) {}
    }
  }

  startBtn.addEventListener('click', function (e) {
    blurIfPointer(e, startBtn);
    if (phase === 'ready' || phase === 'over') startGame();
    else if (phase === 'paused') resume();
  });

  pauseBtn.addEventListener('click', function (e) {
    blurIfPointer(e, pauseBtn);
    togglePause();
  });

  restartBtn.addEventListener('click', function (e) {
    blurIfPointer(e, restartBtn);
    startGame();
  });

  /* ---------- 生命周期 ---------- */

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && phase === 'playing') pause();
  });

  window.addEventListener('pagehide', function () {
    stopLoop();
    if (phase === 'playing') pause();
  });

  window.addEventListener('pageshow', function () {
    startLoop();
  });

  buildBoard();
  resetToReady();
  startLoop();
})();
