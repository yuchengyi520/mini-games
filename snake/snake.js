(function () {
  'use strict';

  var canvas = document.getElementById('board');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('score');
  var bestEl = document.getElementById('best');
  var overlay = document.getElementById('overlay');
  var ovKicker = document.getElementById('ovKicker');
  var ovTitle = document.getElementById('ovTitle');
  var ovText = document.getElementById('ovText');
  var startBtn = document.getElementById('startBtn');
  var pauseBtn = document.getElementById('pauseBtn');
  var restartBtn = document.getElementById('restartBtn');

  var COLS = 20;
  var ROWS = 20;
  var SIZE = 480; // 逻辑坐标系
  var CELL = SIZE / COLS;
  var BEST_KEY = 'daily-mini-games:snake:best';

  var best = 0;
  try {
    best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch (e) {
    best = 0;
  }

  var snake = [];
  var dir = { x: 1, y: 0 };
  var queue = [];
  var food = { x: 0, y: 0 };
  var score = 0;
  var phase = 'ready'; // ready | playing | paused | over
  var stepMs = 150;
  var lastStep = 0;
  var newRecord = false;
  var swipeStart = null;

  /* ---------- 工具 ---------- */

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
  }

  function mixHex(a, b, t) {
    var pa = parseInt(a.slice(1), 16);
    var pb = parseInt(b.slice(1), 16);
    var r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
    var g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
    var bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  function spawnFood() {
    var free = [];
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var occupied = false;
        for (var i = 0; i < snake.length; i++) {
          if (snake[i].x === x && snake[i].y === y) {
            occupied = true;
            break;
          }
        }
        if (!occupied) free.push({ x: x, y: y });
      }
    }
    if (!free.length) return;
    food = free[Math.floor(Math.random() * free.length)];
  }

  function updateScore() {
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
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

  /* ---------- 状态切换 ---------- */

  function resizeCanvas() {
    var rect = canvas.getBoundingClientRect();
    var cssSize = rect.width || SIZE;
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var px = Math.round(cssSize * dpr);
    if (canvas.width !== px) {
      canvas.width = px;
      canvas.height = px;
    }
  }

  function reset() {
    snake = [
      { x: 9, y: 10 },
      { x: 8, y: 10 },
      { x: 7, y: 10 }
    ];
    dir = { x: 1, y: 0 };
    queue = [];
    score = 0;
    stepMs = 150;
    newRecord = false;
    phase = 'ready';
    spawnFood();
    updateScore();
    pauseBtn.textContent = '暂停';
    pauseBtn.disabled = false;
    showOverlay('准备开始', '贪吃蛇', '用方向键 / WASD 或滑动屏幕控制方向，吃掉果实变长。', '开始游戏');
    resizeCanvas();
    draw(performance.now());
  }

  function beginPlay() {
    phase = 'playing';
    lastStep = performance.now();
    hideOverlay();
    pauseBtn.textContent = '暂停';
  }

  function pause() {
    if (phase !== 'playing') return;
    phase = 'paused';
    pauseBtn.textContent = '继续';
    showOverlay('已暂停', '休息一下', '按空格键或点击下方按钮继续游戏。', '继续游戏');
  }

  function resume() {
    if (phase !== 'paused') return;
    phase = 'playing';
    lastStep = performance.now();
    hideOverlay();
    pauseBtn.textContent = '暂停';
  }

  function togglePause() {
    if (phase === 'playing') pause();
    else if (phase === 'paused') resume();
  }

  function gameOver() {
    phase = 'over';
    pauseBtn.textContent = '暂停';
    pauseBtn.disabled = true;
    var msg = newRecord
      ? '刷新了个人最高分，漂亮！'
      : '最高分 ' + best + ' 分，差一点就破纪录了。';
    showOverlay('游戏结束', '得分 ' + score, msg + ' 按 R 也可以快速重开。', '再来一局');
  }

  /* ---------- 输入 ---------- */

  function setDir(nx, ny) {
    if (phase === 'ready') {
      if (nx === -dir.x && ny === -dir.y) return; // 不能一上来就反向
      if (!(nx === dir.x && ny === dir.y)) queue.push({ x: nx, y: ny });
      beginPlay();
      return;
    }
    if (phase !== 'playing') return;
    var last = queue.length ? queue[queue.length - 1] : dir;
    if (nx === -last.x && ny === -last.y) return; // 不能反向
    if (nx === last.x && ny === last.y) return; // 方向未变
    if (queue.length < 2) queue.push({ x: nx, y: ny });
  }

  document.addEventListener('keydown', function (e) {
    var k = e.key;
    var tag = e.target && e.target.tagName;
    var interactive = tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA';

    if (k === 'ArrowUp' || k === 'w' || k === 'W') {
      setDir(0, -1);
    } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
      setDir(0, 1);
    } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
      setDir(-1, 0);
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
      setDir(1, 0);
    } else if (k === ' ' || k === 'Spacebar') {
      if (interactive) return;
      togglePause();
    } else if (k === 'r' || k === 'R') {
      if (interactive || e.metaKey || e.ctrlKey) return;
      reset();
    } else {
      return;
    }
    e.preventDefault();
  });

  startBtn.addEventListener('click', function () {
    if (phase === 'ready') {
      beginPlay();
    } else if (phase === 'paused') {
      resume();
    } else if (phase === 'over') {
      reset();
      beginPlay();
    }
  });

  pauseBtn.addEventListener('click', togglePause);
  restartBtn.addEventListener('click', reset);

  // 画布滑动
  canvas.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    swipeStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {}
  });

  canvas.addEventListener('pointerup', function (e) {
    if (!swipeStart) return;
    var dx = e.clientX - swipeStart.x;
    var dy = e.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      setDir(dx > 0 ? 1 : -1, 0);
    } else {
      setDir(0, dy > 0 ? 1 : -1);
    }
  });

  canvas.addEventListener('pointercancel', function () {
    swipeStart = null;
  });

  // 屏幕方向键
  document.querySelectorAll('.dpad-btn').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      var d = btn.getAttribute('data-dir');
      if (d === 'up') setDir(0, -1);
      else if (d === 'down') setDir(0, 1);
      else if (d === 'left') setDir(-1, 0);
      else if (d === 'right') setDir(1, 0);
    });
  });

  /* ---------- 游戏逻辑 ---------- */

  function step() {
    if (queue.length) dir = queue.shift();

    var head = snake[0];
    var nx = head.x + dir.x;
    var ny = head.y + dir.y;

    if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) {
      gameOver();
      return;
    }

    var eating = nx === food.x && ny === food.y;
    var limit = eating ? snake.length : snake.length - 1;
    for (var i = 0; i < limit; i++) {
      if (snake[i].x === nx && snake[i].y === ny) {
        gameOver();
        return;
      }
    }

    snake.unshift({ x: nx, y: ny });

    if (eating) {
      score += 10;
      if (score > best) {
        best = score;
        newRecord = true;
        try {
          localStorage.setItem(BEST_KEY, String(best));
        } catch (e) {}
      }
      updateScore();
      stepMs = Math.max(72, 150 - Math.floor(score / 50) * 9);
      spawnFood();
    } else {
      snake.pop();
    }
  }

  /* ---------- 绘制 ---------- */

  function draw(now) {
    var scale = canvas.width / SIZE;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // 背景
    ctx.fillStyle = '#12201a';
    ctx.fillRect(0, 0, SIZE, SIZE);

    // 网格
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var i = 1; i < COLS; i++) {
      ctx.moveTo(i * CELL, 0);
      ctx.lineTo(i * CELL, SIZE);
      ctx.moveTo(0, i * CELL);
      ctx.lineTo(SIZE, i * CELL);
    }
    ctx.stroke();

    // 果实
    var pulse = 1 + Math.sin(now / 260) * 0.07;
    var fx = food.x * CELL + CELL / 2;
    var fy = food.y * CELL + CELL / 2;
    var fr = CELL * 0.33 * pulse;
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fillStyle = '#e4603a';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(fx + fr * 0.3, fy - fr * 1.0, fr * 0.34, fr * 0.17, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = '#7dd7b9';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(fx - fr * 0.3, fy - fr * 0.3, fr * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();

    // 蛇身
    for (var j = snake.length - 1; j >= 0; j--) {
      var seg = snake[j];
      var t = snake.length > 1 ? j / (snake.length - 1) : 0;
      var pad = j === 0 ? 1.5 : 2.4;
      ctx.fillStyle = j === 0 ? '#a5ecd6' : mixHex('#7dd7b9', '#2b7563', t);
      roundRect(seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2, j === 0 ? 7 : 6);
      ctx.fill();
    }

    // 蛇眼
    var head = snake[0];
    if (head) {
      var hx = head.x * CELL + CELL / 2;
      var hy = head.y * CELL + CELL / 2;
      var px = -dir.y;
      var py = dir.x;
      var off = CELL * 0.2;
      var fwd = CELL * 0.16;
      ctx.fillStyle = '#12201a';
      for (var s = -1; s <= 1; s += 2) {
        ctx.beginPath();
        ctx.arc(hx + dir.x * fwd + px * off * s, hy + dir.y * fwd + py * off * s, CELL * 0.085, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function loop(now) {
    if (phase === 'playing' && now - lastStep >= stepMs) {
      lastStep = now;
      step();
    }
    draw(now);
    window.requestAnimationFrame(loop);
  }

  /* ---------- 初始化 ---------- */

  window.addEventListener('resize', function () {
    resizeCanvas();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && phase === 'playing') pause();
  });

  resizeCanvas();
  reset();
  window.requestAnimationFrame(loop);
})();
