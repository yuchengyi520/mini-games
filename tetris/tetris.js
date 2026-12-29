(function () {
  'use strict';

  var canvas = document.getElementById('board');
  var ctx = canvas.getContext('2d');
  var nextCanvas = document.getElementById('next');
  var nctx = nextCanvas.getContext('2d');
  var scoreEl = document.getElementById('score');
  var bestEl = document.getElementById('best');
  var levelEl = document.getElementById('level');
  var linesEl = document.getElementById('lines');
  var overlay = document.getElementById('overlay');
  var ovKicker = document.getElementById('ovKicker');
  var ovTitle = document.getElementById('ovTitle');
  var ovText = document.getElementById('ovText');
  var startBtn = document.getElementById('startBtn');
  var pauseBtn = document.getElementById('pauseBtn');
  var restartBtn = document.getElementById('restartBtn');
  var padBtns = document.querySelectorAll('.pad-btn');

  /* ---------- 常量 ---------- */

  var COLS = 10;
  var ROWS = 20;
  var CELL = 30;
  var W = COLS * CELL;
  var H = ROWS * CELL;
  var BEST_KEY = 'daily-mini-games:tetris:best';
  var LINE_SCORES = [0, 100, 300, 500, 800];

  var COLORS = {
    I: '#7dd7b9',
    O: '#f7dc9a',
    T: '#e4603a',
    S: '#3fae8f',
    Z: '#c9431f',
    J: '#9db5a8',
    L: '#f0b27a'
  };

  var BASE = {
    I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
    J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
    L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
    O: [[1, 1], [1, 1]],
    S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
    T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
    Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]]
  };

  function cloneMat(m) {
    return m.map(function (row) { return row.slice(); });
  }

  function rotCW(m) {
    var n = m.length;
    var out = [];
    for (var y = 0; y < n; y++) {
      var row = [];
      for (var x = 0; x < n; x++) {
        row.push(m[n - 1 - x][y]);
      }
      out.push(row);
    }
    return out;
  }

  var PIECES = {};
  Object.keys(BASE).forEach(function (type) {
    var states = [cloneMat(BASE[type])];
    for (var i = 1; i < 4; i++) states.push(rotCW(states[i - 1]));
    PIECES[type] = states;
  });

  /* ---------- 状态 ---------- */

  var best = 0;
  try {
    var parsed = parseInt(localStorage.getItem(BEST_KEY) || '0', 10);
    if (isFinite(parsed) && parsed > 0) best = parsed;
  } catch (e) {
    best = 0;
  }

  var stack = [];
  var bag = [];
  var nextTypeName = null;
  var current = null;
  var score = 0;
  var lines = 0;
  var level = 1;
  var phase = 'ready'; // ready | playing | paused | over
  var lastDrop = 0;
  var newRecord = false;
  var rafId = null;
  var drag = null;

  /* ---------- 工具 ---------- */

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    if (typeof c.roundRect === 'function') {
      c.roundRect(x, y, w, h, r);
    } else {
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    }
  }

  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function tile(c, x, y, size, color) {
    var pad = Math.max(1, size * 0.06);
    var s = size - pad * 2;
    var r = Math.max(3, size * 0.18);
    roundRect(c, x + pad, y + pad, s, s, r);
    c.fillStyle = color;
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.34)';
    roundRect(c, x + pad + s * 0.12, y + pad + s * 0.12, s * 0.76, s * 0.16, s * 0.08);
    c.fill();
    c.fillStyle = 'rgba(0,0,0,0.16)';
    roundRect(c, x + pad + s * 0.12, y + pad + s * 0.72, s * 0.76, s * 0.16, s * 0.08);
    c.fill();
  }

  function ghostTile(c, x, y, size, color) {
    var pad = Math.max(1, size * 0.09);
    var s = size - pad * 2;
    roundRect(c, x + pad, y + pad, s, s, Math.max(3, size * 0.18));
    c.fillStyle = hexA(color, 0.13);
    c.fill();
    c.strokeStyle = hexA(color, 0.5);
    c.lineWidth = Math.max(1, size * 0.05);
    c.stroke();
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
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
    levelEl.textContent = String(level);
    linesEl.textContent = String(lines);
  }

  function addScore(points) {
    if (!points) return;
    score += points;
    if (score > best) {
      best = score;
      newRecord = true;
      try {
        localStorage.setItem(BEST_KEY, String(best));
      } catch (e) {}
    }
    updateHud();
  }

  function dropInterval() {
    return Math.max(90, Math.round(800 * Math.pow(0.86, level - 1)));
  }

  /* ---------- 随机方块（7-bag） ---------- */

  function pullBag() {
    if (!bag.length) {
      bag = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];
      for (var i = bag.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
    }
    return bag.pop();
  }

  /* ---------- 尺寸 ---------- */

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var rect = canvas.getBoundingClientRect();
    var cssW = rect.width || W;
    var pxW = Math.max(1, Math.round(cssW * dpr));
    var pxH = Math.max(1, Math.round(cssW * 2 * dpr));
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
    var nrect = nextCanvas.getBoundingClientRect();
    var ncss = nrect.width || 88;
    var npx = Math.max(1, Math.round(ncss * dpr));
    if (nextCanvas.width !== npx || nextCanvas.height !== npx) {
      nextCanvas.width = npx;
      nextCanvas.height = npx;
    }
  }

  /* ---------- 状态切换 ---------- */

  function resetState() {
    stack = [];
    for (var r = 0; r < ROWS; r++) {
      var row = [];
      for (var c = 0; c < COLS; c++) row.push(null);
      stack.push(row);
    }
    bag = [];
    nextTypeName = null;
    current = null;
    score = 0;
    lines = 0;
    level = 1;
    newRecord = false;
    lastDrop = 0;
    drag = null;
    updateHud();
  }

  function resetToReady() {
    resetState();
    phase = 'ready';
    pauseBtn.textContent = '暂停';
    pauseBtn.disabled = true;
    showOverlay('准备开始', '俄罗斯方块', '移动和旋转下落的方块，填满整行就能消除得分。方块堆到顶部时游戏结束。', '开始游戏');
    resize();
  }

  function startGame() {
    resetState();
    phase = 'playing';
    pauseBtn.textContent = '暂停';
    pauseBtn.disabled = false;
    hideOverlay();
    spawn();
    lastDrop = performance.now();
  }

  function pause() {
    if (phase !== 'playing') return;
    phase = 'paused';
    drag = null;
    pauseBtn.textContent = '继续';
    showOverlay('已暂停', '休息一下', '按 P 键或点击下方按钮继续游戏。', '继续游戏');
  }

  function resume() {
    if (phase !== 'paused') return;
    phase = 'playing';
    lastDrop = performance.now();
    pauseBtn.textContent = '暂停';
    hideOverlay();
  }

  function togglePause() {
    if (phase === 'playing') pause();
    else if (phase === 'paused') resume();
  }

  function gameOver() {
    phase = 'over';
    drag = null;
    pauseBtn.textContent = '暂停';
    pauseBtn.disabled = true;
    var msg = newRecord
      ? '刷新了个人最高分！到达等级 ' + level + '，消除 ' + lines + ' 行。按 R 也可以快速重开。'
      : '到达等级 ' + level + '，消除 ' + lines + ' 行，最高分 ' + best + ' 分。按 R 也可以快速重开。';
    showOverlay('游戏结束', '得分 ' + score, msg, '再来一局');
  }

  /* ---------- 碰撞与落子 ---------- */

  function collide(mat, x, y) {
    for (var r = 0; r < mat.length; r++) {
      for (var c = 0; c < mat[r].length; c++) {
        if (!mat[r][c]) continue;
        var cx = x + c;
        var cy = y + r;
        if (cx < 0 || cx >= COLS || cy >= ROWS) return true;
        if (cy >= 0 && stack[cy][cx]) return true;
      }
    }
    return false;
  }

  function spawn() {
    if (!nextTypeName) nextTypeName = pullBag();
    var type = nextTypeName;
    nextTypeName = pullBag();
    var mat = PIECES[type][0];
    current = {
      type: type,
      mat: mat,
      rot: 0,
      x: Math.floor((COLS - mat.length) / 2),
      y: 0
    };
    lastDrop = performance.now();
    if (collide(current.mat, current.x, current.y)) {
      current = null;
      gameOver();
    }
  }

  function clearLines() {
    var cleared = 0;
    for (var r = ROWS - 1; r >= 0; r--) {
      var full = true;
      for (var c = 0; c < COLS; c++) {
        if (!stack[r][c]) {
          full = false;
          break;
        }
      }
      if (full) {
        stack.splice(r, 1);
        var fresh = [];
        for (var k = 0; k < COLS; k++) fresh.push(null);
        stack.unshift(fresh);
        cleared++;
        r++;
      }
    }
    return cleared;
  }

  function lockPiece() {
    if (!current) return;
    var mat = current.mat;
    var color = COLORS[current.type];
    var topped = false;
    for (var r = 0; r < mat.length; r++) {
      for (var c = 0; c < mat[r].length; c++) {
        if (!mat[r][c]) continue;
        var cx = current.x + c;
        var cy = current.y + r;
        if (cy < 0) {
          topped = true;
          continue;
        }
        if (cx >= 0 && cx < COLS && cy < ROWS) stack[cy][cx] = color;
      }
    }
    var cleared = clearLines();
    if (cleared > 0) {
      lines += cleared;
      addScore(LINE_SCORES[cleared] * level);
      level = Math.floor(lines / 10) + 1;
      updateHud();
    }
    if (topped) {
      current = null;
      gameOver();
      return;
    }
    spawn();
  }

  /* ---------- 操作 ---------- */

  function move(dx) {
    if (phase === 'ready') startGame();
    if (phase !== 'playing' || !current) return;
    if (!collide(current.mat, current.x + dx, current.y)) {
      current.x += dx;
    }
  }

  function rotate(dir) {
    if (phase === 'ready') startGame();
    if (phase !== 'playing' || !current) return;
    var nextRot = (current.rot + (dir > 0 ? 1 : 3)) % 4;
    var mat = PIECES[current.type][nextRot];
    var kicks = [0, -1, 1, -2, 2];
    var i;
    for (i = 0; i < kicks.length; i++) {
      if (!collide(mat, current.x + kicks[i], current.y)) {
        current.rot = nextRot;
        current.mat = mat;
        current.x += kicks[i];
        return;
      }
    }
    for (i = 0; i < kicks.length; i++) {
      if (!collide(mat, current.x + kicks[i], current.y - 1)) {
        current.rot = nextRot;
        current.mat = mat;
        current.x += kicks[i];
        current.y -= 1;
        return;
      }
    }
  }

  function gravityStep() {
    if (!current) return;
    if (!collide(current.mat, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }

  function softDrop() {
    if (phase === 'ready') startGame();
    if (phase !== 'playing' || !current) return;
    if (!collide(current.mat, current.x, current.y + 1)) {
      current.y++;
      addScore(1);
      lastDrop = performance.now();
    } else {
      lockPiece();
    }
  }

  function hardDrop() {
    if (phase !== 'playing' || !current) return;
    var cells = 0;
    while (!collide(current.mat, current.x, current.y + 1)) {
      current.y++;
      cells++;
    }
    if (cells > 0) addScore(cells * 2);
    lastDrop = performance.now();
    lockPiece();
  }

  /* ---------- 绘制 ---------- */

  function drawBoard() {
    var sx = canvas.width / W;
    var sy = canvas.height / H;
    ctx.setTransform(sx, 0, 0, sy, 0, 0);

    ctx.fillStyle = '#12201a';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var i = 1; i < COLS; i++) {
      ctx.moveTo(i * CELL, 0);
      ctx.lineTo(i * CELL, H);
    }
    for (var j = 1; j < ROWS; j++) {
      ctx.moveTo(0, j * CELL);
      ctx.lineTo(W, j * CELL);
    }
    ctx.stroke();

    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var cellColor = stack[r][c];
        if (cellColor) tile(ctx, c * CELL, r * CELL, CELL, cellColor);
      }
    }

    if (current && (phase === 'playing' || phase === 'paused')) {
      var color = COLORS[current.type];
      var mat = current.mat;

      if (phase === 'playing') {
        var gy = current.y;
        while (!collide(mat, current.x, gy + 1)) gy++;
        if (gy !== current.y) {
          for (var gr = 0; gr < mat.length; gr++) {
            for (var gc = 0; gc < mat[gr].length; gc++) {
              if (!mat[gr][gc]) continue;
              var gcy = gy + gr;
              if (gcy >= 0) ghostTile(ctx, (current.x + gc) * CELL, gcy * CELL, CELL, color);
            }
          }
        }
      }

      for (var pr = 0; pr < mat.length; pr++) {
        for (var pc = 0; pc < mat[pr].length; pc++) {
          if (!mat[pr][pc]) continue;
          var pcy = current.y + pr;
          if (pcy >= 0) tile(ctx, (current.x + pc) * CELL, pcy * CELL, CELL, color);
        }
      }
    }
  }

  function drawNext() {
    var S = 120;
    var scale = nextCanvas.width / S;
    nctx.setTransform(scale, 0, 0, scale, 0, 0);
    nctx.clearRect(0, 0, S, S);

    nctx.strokeStyle = 'rgba(255,255,255,0.045)';
    nctx.lineWidth = 1;
    nctx.beginPath();
    for (var g = 1; g < 4; g++) {
      nctx.moveTo(g * 30, 0);
      nctx.lineTo(g * 30, S);
      nctx.moveTo(0, g * 30);
      nctx.lineTo(S, g * 30);
    }
    nctx.stroke();

    if (!nextTypeName) return;
    var mat = PIECES[nextTypeName][0];
    var minR = mat.length;
    var maxR = -1;
    var minC = mat.length;
    var maxC = -1;
    for (var r = 0; r < mat.length; r++) {
      for (var c = 0; c < mat[r].length; c++) {
        if (!mat[r][c]) continue;
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      }
    }
    if (maxR < 0) return;

    var cellN = 21;
    var bw = (maxC - minC + 1) * cellN;
    var bh = (maxR - minR + 1) * cellN;
    var offX = (S - bw) / 2 - minC * cellN;
    var offY = (S - bh) / 2 - minR * cellN;
    var color = COLORS[nextTypeName];
    for (var pr = 0; pr < mat.length; pr++) {
      for (var pc = 0; pc < mat[pr].length; pc++) {
        if (!mat[pr][pc]) continue;
        tile(nctx, offX + pc * cellN, offY + pr * cellN, cellN, color);
      }
    }
  }

  function draw() {
    drawBoard();
    drawNext();
  }

  function loop(now) {
    if (phase === 'playing') {
      if (now - lastDrop >= dropInterval()) {
        lastDrop = now;
        gravityStep();
      }
    }
    draw();
    rafId = window.requestAnimationFrame(loop);
  }

  function startLoop() {
    if (rafId === null) rafId = window.requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  /* ---------- 键盘 ---------- */

  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key;
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    var interactive = tag === 'BUTTON' || tag === 'A';

    if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
      e.preventDefault();
      move(-1);
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
      e.preventDefault();
      move(1);
    } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
      e.preventDefault();
      softDrop();
    } else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'x' || k === 'X') {
      e.preventDefault();
      rotate(1);
    } else if (k === 'z' || k === 'Z') {
      e.preventDefault();
      rotate(-1);
    } else if (k === ' ' || k === 'Spacebar') {
      if (interactive) return;
      e.preventDefault();
      if (phase === 'playing') hardDrop();
      else if (phase === 'paused') resume();
      else startGame();
    } else if (k === 'Enter') {
      if (interactive) return;
      e.preventDefault();
      if (phase === 'paused') resume();
      else if (phase === 'ready' || phase === 'over') startGame();
    } else if (k === 'p' || k === 'P' || k === 'Escape') {
      if (phase === 'playing' || phase === 'paused') {
        e.preventDefault();
        togglePause();
      }
    } else if (k === 'r' || k === 'R') {
      e.preventDefault();
      startGame();
    }
  });

  /* ---------- 按钮与触屏 ---------- */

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

  Array.prototype.forEach.call(padBtns, function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      blurIfPointer(e, btn);
      var act = btn.getAttribute('data-act');
      if (phase === 'ready') {
        startGame();
        if (act === 'drop') return;
      }
      if (phase !== 'playing') return;
      if (act === 'left') move(-1);
      else if (act === 'right') move(1);
      else if (act === 'down') softDrop();
      else if (act === 'rotate') rotate(1);
      else if (act === 'drop') hardDrop();
    });
  });

  /* 画布手势：轻点旋转、左右滑动移动、向下滑动落底 */
  canvas.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (phase !== 'playing') return;
    drag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      anchorX: e.clientX,
      moved: false
    };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {}
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id || phase !== 'playing') return;
    var step = 22;
    var dx = e.clientX - drag.anchorX;
    while (Math.abs(dx) >= step) {
      var dir = dx > 0 ? 1 : -1;
      move(dir);
      drag.anchorX += dir * step;
      drag.moved = true;
      dx = e.clientX - drag.anchorX;
    }
  });

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var info = drag;
    drag = null;
    if (phase !== 'playing' || info.moved) return;
    var dx = e.clientX - info.startX;
    var dy = e.clientY - info.startY;
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      rotate(1);
    } else if (dy > 26 && Math.abs(dy) > Math.abs(dx)) {
      hardDrop();
    }
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', function () {
    drag = null;
  });

  /* ---------- 生命周期 ---------- */

  window.addEventListener('resize', resize);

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

  resize();
  resetToReady();
  startLoop();
})();
