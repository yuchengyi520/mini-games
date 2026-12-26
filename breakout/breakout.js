(function () {
  'use strict';

  var canvas = document.getElementById('board');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('score');
  var bestEl = document.getElementById('best');
  var livesEl = document.getElementById('lives');
  var levelEl = document.getElementById('levelText');
  var bricksEl = document.getElementById('bricksText');
  var overlay = document.getElementById('overlay');
  var ovKicker = document.getElementById('ovKicker');
  var ovTitle = document.getElementById('ovTitle');
  var ovText = document.getElementById('ovText');
  var startBtn = document.getElementById('startBtn');
  var pauseBtn = document.getElementById('pauseBtn');
  var restartBtn = document.getElementById('restartBtn');

  /* ---------- 常量 ---------- */

  var W = 480; // 逻辑坐标系宽
  var H = 600; // 逻辑坐标系高
  var BEST_KEY = 'daily-mini-games:breakout:best';

  var PADDLE_SPEED = 470;
  var PADDLE_W = 86;
  var PADDLE_H = 12;
  var PADDLE_Y = H - 44;
  var BALL_R = 7;
  var BASE_SPEED = 325;
  var MAX_SPEED = 580;

  var COLS = 9;
  var BRICK_TOP = 62;
  var BRICK_H = 18;
  var BRICK_GAP = 7;
  var BRICK_SIDE = 25;
  var BRICK_W = (W - BRICK_SIDE * 2 - BRICK_GAP * (COLS - 1)) / COLS;

  // 三关布局：'.' 空位，1 = 绿色单层砖块，2 = 橙色双层砖块
  var LEVELS = [
    [
      '222222222',
      '111111111',
      '111111111',
      '111111111',
      '111111111'
    ],
    [
      '..22222..',
      '.2211122.',
      '221111122',
      '111111111',
      '111111111'
    ],
    [
      '222222222',
      '211111112',
      '.2111112.',
      '..21112..',
      '...212...'
    ]
  ];
  var LEVEL_SPEED = [1, 1.12, 1.24];

  var reducedMotion = false;
  try {
    reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) {}

  /* ---------- 状态 ---------- */

  var best = 0;
  try {
    best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch (e) {
    best = 0;
  }

  var phase = 'ready'; // ready | serving | playing | paused | levelclear | over | won
  var score = 0;
  var lives = 3;
  var level = 1;
  var speedBoost = 0;
  var newRecord = false;

  var bricks = [];
  var bricksLeft = 0;
  var particles = [];

  var paddle = { x: W / 2, y: PADDLE_Y, w: PADDLE_W, h: PADDLE_H };
  var ball = { x: W / 2, y: 0, vx: 0, vy: 0, r: BALL_R };

  var keyState = { left: false, right: false };
  var pad = { left: false, right: false };
  var dragging = false;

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

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  /* ---------- 关卡与记录 ---------- */

  function buildLevel() {
    bricks = [];
    bricksLeft = 0;
    var rows = LEVELS[level - 1];
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      for (var c = 0; c < COLS; c++) {
        var ch = row.charAt(c);
        if (ch !== '1' && ch !== '2') continue;
        var hp = parseInt(ch, 10);
        bricks.push({
          x: BRICK_SIDE + c * (BRICK_W + BRICK_GAP),
          y: BRICK_TOP + r * (BRICK_H + BRICK_GAP),
          w: BRICK_W,
          h: BRICK_H,
          hp: hp,
          alive: true,
          flash: 0
        });
        bricksLeft++;
      }
    }
  }

  function currentSpeed() {
    return Math.min(MAX_SPEED, BASE_SPEED * LEVEL_SPEED[level - 1] + speedBoost);
  }

  function updateBest() {
    if (score > best) {
      best = score;
      newRecord = true;
      bestEl.textContent = String(best);
      try {
        localStorage.setItem(BEST_KEY, String(best));
      } catch (e) {}
    }
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
    livesEl.textContent = String(lives);
    levelEl.textContent = '第 ' + level + ' / ' + LEVELS.length + ' 关';
    bricksEl.textContent = '剩余砖块 ' + bricksLeft;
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

  function setPauseEnabled(enabled, label) {
    pauseBtn.disabled = !enabled;
    pauseBtn.textContent = label || '暂停';
  }

  /* ---------- 小球与挡板 ---------- */

  function attachBall() {
    ball.x = paddle.x;
    ball.y = paddle.y - paddle.h / 2 - ball.r - 0.5;
    ball.vx = 0;
    ball.vy = 0;
  }

  function normalizeBall() {
    var sp = currentSpeed();
    var mag = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (mag < 0.0001) return;
    var vx = ball.vx / mag * sp;
    var vy = ball.vy / mag * sp;
    var minVy = sp * 0.3;
    if (Math.abs(vy) < minVy) {
      var signY = vy >= 0 ? 1 : -1;
      var signX = vx >= 0 ? 1 : -1;
      vy = signY * minVy;
      vx = signX * Math.sqrt(Math.max(0, sp * sp - vy * vy));
    }
    ball.vx = vx;
    ball.vy = vy;
  }

  function launchBall() {
    attachBall();
    var sp = currentSpeed();
    var a = (0.32 + Math.random() * 0.36) * (Math.random() < 0.5 ? -1 : 1);
    ball.vx = Math.sin(a) * sp;
    ball.vy = -Math.cos(a) * sp;
    phase = 'playing';
    setPauseEnabled(true, '暂停');
  }

  /* ---------- 粒子 ---------- */

  function spawnParticles(x, y, color) {
    if (reducedMotion) return;
    for (var i = 0; i < 6; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 40 + Math.random() * 110;
      var life = 0.42 + Math.random() * 0.28;
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        life: life,
        maxLife: life,
        size: 2 + Math.random() * 2.4,
        color: color
      });
    }
    if (particles.length > 90) particles.splice(0, particles.length - 90);
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
    }
  }

  /* ---------- 流程控制 ---------- */

  function resetInput() {
    keyState.left = false;
    keyState.right = false;
    pad.left = false;
    pad.right = false;
    dragging = false;
    var downs = document.querySelectorAll('.pad-btn.is-down');
    for (var i = 0; i < downs.length; i++) downs[i].classList.remove('is-down');
  }

  function prepareBoard() {
    score = 0;
    lives = 3;
    level = 1;
    speedBoost = 0;
    newRecord = false;
    particles = [];
    buildLevel();
    paddle.x = W / 2;
    attachBall();
    updateHud();
  }

  function resetToReady() {
    resetInput();
    prepareBoard();
    phase = 'ready';
    setPauseEnabled(false, '暂停');
    showOverlay('准备开始', '打砖块', '左右移动挡板把球反弹回去，击碎全部砖块即可过关。共 3 关、3 条命。', '开始游戏');
    resizeCanvas();
  }

  function startGame() {
    resetInput();
    prepareBoard();
    hideOverlay();
    launchBall();
  }

  function nextLevel() {
    resetInput();
    level += 1;
    speedBoost = 0;
    particles = [];
    buildLevel();
    paddle.x = W / 2;
    attachBall();
    updateHud();
    phase = 'serving';
    setPauseEnabled(false, '暂停');
    hideOverlay();
  }

  function pause() {
    if (phase !== 'playing') return;
    phase = 'paused';
    resetInput();
    pauseBtn.textContent = '继续';
    showOverlay('已暂停', '休息一下', '按空格键或点击下方按钮继续游戏。', '继续游戏');
  }

  function resume() {
    if (phase !== 'paused') return;
    phase = 'playing';
    hideOverlay();
    pauseBtn.textContent = '暂停';
  }

  function togglePause() {
    if (phase === 'playing') pause();
    else if (phase === 'paused') resume();
  }

  function loseLife() {
    lives -= 1;
    updateHud();
    resetInput();
    if (lives <= 0) {
      gameOver();
      return;
    }
    phase = 'serving';
    paddle.x = clamp(paddle.x, paddle.w / 2, W - paddle.w / 2);
    attachBall();
    setPauseEnabled(false, '暂停');
  }

  function gameOver() {
    phase = 'over';
    setPauseEnabled(false, '暂停');
    var msg = newRecord
      ? '刷新了个人最高分，漂亮！按 R 或点击按钮再来一局。'
      : '最高分 ' + best + ' 分，差一点就破纪录了。按 R 也可以快速重开。';
    showOverlay('游戏结束', '得分 ' + score, msg, '再来一局');
  }

  function levelClear() {
    var bonus = 100 * level;
    score += bonus;
    updateBest();
    updateHud();
    resetInput();
    setPauseEnabled(false, '暂停');
    if (level >= LEVELS.length) {
      phase = 'won';
      var winMsg = newRecord
        ? '三关全部通过，还刷新了个人最高分，厉害！'
        : '三关全部通过！最高分 ' + best + ' 分，再来一局挑战更高分。';
      showOverlay('全部通关', '漂亮！', winMsg, '再来一局');
    } else {
      phase = 'levelclear';
      showOverlay('第 ' + level + ' 关完成', '过关！', '过关奖励 +' + bonus + ' 分，下一关球速会更快。按 Enter 进入下一关。', '进入第 ' + (level + 1) + ' 关');
    }
  }

  function hitBrick(b) {
    score += 10;
    b.flash = performance.now() + 160;
    b.hp -= 1;
    if (b.hp <= 0) {
      b.alive = false;
      bricksLeft -= 1;
      score += 10;
      speedBoost = Math.min(110, speedBoost + 4);
      spawnParticles(b.x + b.w / 2, b.y + b.h / 2, '#7dd7b9');
      normalizeBall();
      updateBest();
      updateHud();
      if (bricksLeft <= 0) levelClear();
      return;
    }
    updateBest();
    updateHud();
  }

  /* ---------- 物理 ---------- */

  function stepBall(dt) {
    var r = ball.r;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // 左右墙
    if (ball.x - r < 0) {
      ball.x = r;
      ball.vx = Math.abs(ball.vx);
    } else if (ball.x + r > W) {
      ball.x = W - r;
      ball.vx = -Math.abs(ball.vx);
    }

    // 顶部
    if (ball.y - r < 0) {
      ball.y = r;
      ball.vy = Math.abs(ball.vy);
    }

    // 漏球
    if (ball.y - r > H) {
      loseLife();
      return;
    }

    // 挡板
    var pTop = paddle.y - paddle.h / 2;
    var pBottom = paddle.y + paddle.h / 2;
    var pLeft = paddle.x - paddle.w / 2;
    var pRight = paddle.x + paddle.w / 2;
    if (
      ball.vy > 0 &&
      ball.y + r >= pTop &&
      ball.y - r <= pBottom &&
      ball.x + r >= pLeft &&
      ball.x - r <= pRight
    ) {
      var rel = clamp((ball.x - paddle.x) / (paddle.w / 2), -1, 1);
      var angle = rel * 1.15;
      var sp = currentSpeed();
      ball.vx = Math.sin(angle) * sp;
      ball.vy = -Math.cos(angle) * sp;
      ball.y = pTop - r - 0.1;
    }

    // 砖块
    for (var i = 0; i < bricks.length; i++) {
      var b = bricks[i];
      if (!b.alive) continue;
      var cx = Math.max(b.x, Math.min(ball.x, b.x + b.w));
      var cy = Math.max(b.y, Math.min(ball.y, b.y + b.h));
      var dx = ball.x - cx;
      var dy = ball.y - cy;
      if (dx * dx + dy * dy > r * r) continue;

      var overlapLeft = ball.x + r - b.x;
      var overlapRight = b.x + b.w - (ball.x - r);
      var overlapTop = ball.y + r - b.y;
      var overlapBottom = b.y + b.h - (ball.y - r);
      var minX = Math.min(overlapLeft, overlapRight);
      var minY = Math.min(overlapTop, overlapBottom);
      if (minX < minY) {
        if (overlapLeft < overlapRight) {
          ball.x = b.x - r;
          ball.vx = -Math.abs(ball.vx);
        } else {
          ball.x = b.x + b.w + r;
          ball.vx = Math.abs(ball.vx);
        }
      } else {
        if (overlapTop < overlapBottom) {
          ball.y = b.y - r;
          ball.vy = -Math.abs(ball.vy);
        } else {
          ball.y = b.y + b.h + r;
          ball.vy = Math.abs(ball.vy);
        }
      }
      normalizeBall();
      hitBrick(b);
      if (phase !== 'playing') return;
      break;
    }
  }

  function moveBall(dt) {
    var speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    var steps = Math.max(1, Math.ceil(speed * dt / 4));
    var sdt = dt / steps;
    for (var i = 0; i < steps; i++) {
      if (phase !== 'playing') return;
      stepBall(sdt);
    }
  }

  function update(dt) {
    if (phase === 'paused') return;

    if (particles.length) updateParticles(dt);

    if (phase === 'playing' || phase === 'serving') {
      var dir = 0;
      if (keyState.left || pad.left) dir -= 1;
      if (keyState.right || pad.right) dir += 1;
      if (dir !== 0) paddle.x += dir * PADDLE_SPEED * dt;
      paddle.x = clamp(paddle.x, paddle.w / 2, W - paddle.w / 2);
      if (phase === 'serving') attachBall();
    }

    if (phase === 'playing') moveBall(dt);
  }

  /* ---------- 绘制 ---------- */

  function draw(now) {
    var sx = canvas.width / W;
    var sy = canvas.height / H;
    ctx.setTransform(sx, 0, 0, sy, 0, 0);

    // 背景
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#16261f');
    bg.addColorStop(1, '#0f1b16');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 网格
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var gx = 48; gx < W; gx += 48) {
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, H);
    }
    for (var gy = 48; gy < H; gy += 48) {
      ctx.moveTo(0, gy);
      ctx.lineTo(W, gy);
    }
    ctx.stroke();

    // 底部警戒线
    ctx.strokeStyle = 'rgba(228,96,58,0.22)';
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(0, H - 14);
    ctx.lineTo(W, H - 14);
    ctx.stroke();
    ctx.setLineDash([]);

    // 砖块
    for (var i = 0; i < bricks.length; i++) {
      var b = bricks[i];
      if (!b.alive) continue;
      var isHard = b.hp >= 2;
      roundRect(b.x, b.y, b.w, b.h, 5);
      ctx.fillStyle = isHard ? '#e4603a' : '#7dd7b9';
      ctx.fill();

      // 顶部高光
      ctx.fillStyle = isHard ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.32)';
      roundRect(b.x + 4, b.y + 3, b.w - 8, 3, 1.5);
      ctx.fill();

      // 双层砖块的底部暗纹
      if (isHard) {
        ctx.fillStyle = 'rgba(19,32,27,0.22)';
        roundRect(b.x + 4, b.y + b.h - 5, b.w - 8, 2, 1);
        ctx.fill();
      }

      // 命中闪白
      if (b.flash > now) {
        var fa = Math.max(0, Math.min(1, (b.flash - now) / 160)) * 0.6;
        ctx.fillStyle = 'rgba(255,255,255,' + fa.toFixed(3) + ')';
        roundRect(b.x, b.y, b.w, b.h, 5);
        ctx.fill();
      }
    }

    // 粒子
    for (var pi = 0; pi < particles.length; pi++) {
      var p = particles[pi];
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 挡板
    var px = paddle.x - paddle.w / 2;
    var py = paddle.y - paddle.h / 2;
    var pg = ctx.createLinearGradient(0, py, 0, py + paddle.h);
    pg.addColorStop(0, '#a5ecd6');
    pg.addColorStop(1, '#3fa888');
    ctx.save();
    ctx.shadowColor = 'rgba(125,215,185,0.45)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = pg;
    roundRect(px, py, paddle.w, paddle.h, 6);
    ctx.fill();
    ctx.restore();

    // 小球拖尾
    if (phase === 'playing' && !reducedMotion) {
      var mag = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy) || 1;
      var ux = ball.vx / mag;
      var uy = ball.vy / mag;
      for (var t = 3; t >= 1; t--) {
        var d = t * 7;
        ctx.beginPath();
        ctx.arc(ball.x - ux * d, ball.y - uy * d, ball.r * (1 - t * 0.18), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(244,245,241,' + (0.16 - t * 0.04).toFixed(3) + ')';
        ctx.fill();
      }
    }

    // 小球
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r + 3.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(228,96,58,0.22)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fillStyle = '#f6f2ea';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - ball.r * 0.28, ball.y - ball.r * 0.3, ball.r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill();

    // 发球提示
    if (phase === 'serving') {
      ctx.save();
      ctx.font = '600 16px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var promptText = '按 空格 或 点击棋盘发球';
      var tw = ctx.measureText(promptText).width;
      roundRect(W / 2 - tw / 2 - 16, H - 130, tw + 32, 34, 17);
      ctx.fillStyle = 'rgba(19,32,27,0.74)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(125,215,185,0.42)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#d9e6df';
      ctx.fillText(promptText, W / 2, H - 112.5);
      ctx.restore();
    }
  }

  /* ---------- 主循环 ---------- */

  var lastTs = 0;

  function loop(now) {
    if (!lastTs) lastTs = now;
    var dt = (now - lastTs) / 1000;
    lastTs = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;
    update(dt);
    draw(now);
    window.requestAnimationFrame(loop);
  }

  /* ---------- 输入 ---------- */

  function resizeCanvas() {
    var rect = canvas.getBoundingClientRect();
    var cssW = rect.width || W;
    var cssH = rect.height || Math.round(cssW * H / W);
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var pw = Math.max(1, Math.round(cssW * dpr));
    var ph = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
  }

  document.addEventListener('keydown', function (e) {
    var k = e.key;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var tag = e.target && e.target.tagName;
    var interactive = tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
      keyState.left = true;
      e.preventDefault();
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
      keyState.right = true;
      e.preventDefault();
    } else if (k === ' ' || k === 'Spacebar') {
      if (interactive) return;
      e.preventDefault();
      if (phase === 'serving') launchBall();
      else if (phase === 'playing' || phase === 'paused') togglePause();
      else if (phase === 'ready' || phase === 'over' || phase === 'won') startGame();
    } else if (k === 'Enter') {
      if (interactive) return;
      if (phase === 'ready' || phase === 'over' || phase === 'won') {
        e.preventDefault();
        startGame();
      } else if (phase === 'levelclear') {
        e.preventDefault();
        nextLevel();
      } else if (phase === 'serving') {
        e.preventDefault();
        launchBall();
      }
    } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
      if (interactive) return;
      if (phase === 'serving') {
        e.preventDefault();
        launchBall();
      } else if (phase === 'ready' || phase === 'over' || phase === 'won') {
        e.preventDefault();
        startGame();
      } else if (phase === 'levelclear') {
        e.preventDefault();
        nextLevel();
      }
    } else if (k === 'p' || k === 'P') {
      if (interactive) return;
      togglePause();
    } else if (k === 'r' || k === 'R') {
      if (interactive) return;
      resetToReady();
    }
  });

  document.addEventListener('keyup', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') keyState.left = false;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') keyState.right = false;
  });

  window.addEventListener('blur', resetInput);

  startBtn.addEventListener('click', function () {
    if (phase === 'ready') {
      startGame();
    } else if (phase === 'paused') {
      resume();
    } else if (phase === 'levelclear') {
      nextLevel();
    } else if (phase === 'over' || phase === 'won') {
      startGame();
    }
    try {
      startBtn.blur();
    } catch (err) {}
  });

  pauseBtn.addEventListener('click', togglePause);
  restartBtn.addEventListener('click', resetToReady);

  function canvasX(e) {
    var rect = canvas.getBoundingClientRect();
    var w = rect.width || 1;
    return (e.clientX - rect.left) / w * W;
  }

  function movePaddleTo(x) {
    paddle.x = clamp(x, paddle.w / 2, W - paddle.w / 2);
    if (phase === 'serving' || phase === 'ready') attachBall();
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (phase !== 'playing' && phase !== 'serving') return;
    dragging = true;
    movePaddleTo(canvasX(e));
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {}
    if (phase === 'serving') launchBall();
    e.preventDefault();
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    if (phase !== 'playing' && phase !== 'serving') {
      dragging = false;
      return;
    }
    movePaddleTo(canvasX(e));
    e.preventDefault();
  });

  function endDrag(e) {
    if (e && e.pointerId !== undefined) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch (err) {}
    }
    dragging = false;
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // 屏幕方向按钮（按住持续移动）
  var padBtns = document.querySelectorAll('.pad-btn');
  for (var pb = 0; pb < padBtns.length; pb++) {
    (function (btn) {
      var dir = btn.getAttribute('data-dir');

      function press() {
        if (phase !== 'playing' && phase !== 'serving') return;
        if (dir === 'left') pad.left = true;
        else pad.right = true;
        btn.classList.add('is-down');
        if (phase === 'serving') launchBall();
      }

      function release() {
        if (dir === 'left') pad.left = false;
        else pad.right = false;
        btn.classList.remove('is-down');
      }

      btn.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        press();
        e.preventDefault();
      });
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointerleave', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('click', function (e) {
        // 键盘聚焦后按 Enter / 空格触发的 click（detail 为 0）
        if (e.detail !== 0) return;
        if (phase !== 'playing' && phase !== 'serving') return;
        movePaddleTo(paddle.x + (dir === 'left' ? -36 : 36));
        if (phase === 'serving') launchBall();
      });
    })(padBtns[pb]);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && phase === 'playing') pause();
  });

  window.addEventListener('resize', resizeCanvas);

  /* ---------- 初始化 ---------- */

  resizeCanvas();
  resetToReady();
  window.requestAnimationFrame(loop);
})();
