(function () {
  'use strict';

  var tilesEl = document.getElementById('tiles');
  var boardWrap = document.getElementById('boardWrap');
  var scoreEl = document.getElementById('score');
  var bestEl = document.getElementById('best');
  var overlay = document.getElementById('overlay');
  var ovKicker = document.getElementById('ovKicker');
  var ovTitle = document.getElementById('ovTitle');
  var ovText = document.getElementById('ovText');
  var ovPrimary = document.getElementById('ovPrimary');
  var ovSecondary = document.getElementById('ovSecondary');
  var newBtn = document.getElementById('newBtn');

  var N = 4;
  var BEST_KEY = 'daily-mini-games:2048:best';
  var ANIM_MS = 135;
  var TARGET = 2048;

  var best = 0;
  try {
    best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch (e) {
    best = 0;
  }

  var grid = [];
  var score = 0;
  var tileSeq = 0;
  var busy = false;
  var reachedTarget = false;
  var overlayMode = null; // null | 'win' | 'over'
  var swipeStart = null;

  /* ---------- DOM 辅助 ---------- */

  function valueClass(value) {
    var digits = String(value).length;
    if (digits >= 5) return 'len-5';
    if (digits === 4) return 'len-4';
    if (digits === 3) return 'len-3';
    return '';
  }

  function paintTile(tile) {
    var el = tile.el;
    el.textContent = String(tile.value);
    el.dataset.value = tile.value <= TARGET ? String(tile.value) : 'big';
    el.classList.remove('len-3', 'len-4', 'len-5');
    var vc = valueClass(tile.value);
    if (vc) el.classList.add(vc);
  }

  function createTileEl(tile) {
    var el = document.createElement('div');
    el.className = 'tile';
    el.style.setProperty('--row', tile.row);
    el.style.setProperty('--col', tile.col);
    tile.el = el;
    paintTile(tile);
    tilesEl.appendChild(el);
    return el;
  }

  function pop(el) {
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  function setTilePos(tile, row, col) {
    tile.row = row;
    tile.col = col;
    tile.el.style.setProperty('--row', row);
    tile.el.style.setProperty('--col', col);
  }

  function emptyGrid() {
    var g = [];
    for (var r = 0; r < N; r++) {
      var row = [];
      for (var c = 0; c < N; c++) row.push(null);
      g.push(row);
    }
    return g;
  }

  function updateScore() {
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
  }

  function showOverlay(mode, kicker, title, text, primaryText, secondaryText) {
    overlayMode = mode;
    ovKicker.textContent = kicker;
    ovTitle.textContent = title;
    ovText.textContent = text;
    ovPrimary.textContent = primaryText;
    if (secondaryText) {
      ovSecondary.textContent = secondaryText;
      ovSecondary.hidden = false;
    } else {
      ovSecondary.hidden = true;
    }
    overlay.classList.remove('is-hidden');
  }

  function hideOverlay() {
    overlayMode = null;
    overlay.classList.add('is-hidden');
  }

  /* ---------- 游戏初始化 ---------- */

  function emptyCells() {
    var list = [];
    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        if (!grid[r][c]) list.push({ r: r, c: c });
      }
    }
    return list;
  }

  function spawnTile() {
    var cells = emptyCells();
    if (!cells.length) return null;
    var cell = cells[Math.floor(Math.random() * cells.length)];
    var tile = {
      id: ++tileSeq,
      value: Math.random() < 0.9 ? 2 : 4,
      row: cell.r,
      col: cell.c,
      el: null
    };
    grid[cell.r][cell.c] = tile;
    createTileEl(tile);
    pop(tile.el);
    return tile;
  }

  function newGame() {
    grid = emptyGrid();
    score = 0;
    busy = false;
    reachedTarget = false;
    overlayMode = null;
    tilesEl.innerHTML = '';
    hideOverlay();
    updateScore();
    spawnTile();
    spawnTile();
  }

  /* ---------- 移动逻辑 ---------- */

  function lineCells(dir, index) {
    var cells = [];
    for (var i = 0; i < N; i++) {
      if (dir === 'left') cells.push({ r: index, c: i });
      else if (dir === 'right') cells.push({ r: index, c: N - 1 - i });
      else if (dir === 'up') cells.push({ r: i, c: index });
      else cells.push({ r: N - 1 - i, c: index });
    }
    return cells;
  }

  function lineTiles(dir, index) {
    var tiles = [];
    for (var i = 0; i < N; i++) {
      var cell;
      if (dir === 'left') cell = grid[index][i];
      else if (dir === 'right') cell = grid[index][N - 1 - i];
      else if (dir === 'up') cell = grid[i][index];
      else cell = grid[N - 1 - i][index];
      if (cell) tiles.push(cell);
    }
    return tiles;
  }

  function canMove() {
    if (emptyCells().length) return true;
    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        var v = grid[r][c].value;
        if (r + 1 < N && grid[r + 1][c].value === v) return true;
        if (c + 1 < N && grid[r][c + 1].value === v) return true;
      }
    }
    return false;
  }

  function checkGameOver() {
    if (canMove()) return;
    overlayMode = 'over';
    var text = score >= best ? '本局得分 ' + score + ' 分，刷新了个人最高分！' : '本局得分 ' + score + ' 分，最高分 ' + best + ' 分。';
    showOverlay('over', '游戏结束', '没有可移动的方块了', text, '再来一局', null);
  }

  function move(dir) {
    if (busy || overlayMode) return;

    var next = emptyGrid();
    var moved = false;
    var gained = 0;
    var merges = [];

    for (var index = 0; index < N; index++) {
      var tiles = lineTiles(dir, index);
      var cells = lineCells(dir, index);
      var out = [];

      for (var i = 0; i < tiles.length; i++) {
        var t = tiles[i];
        var last = out[out.length - 1];
        if (last && !last.merged && last.value === t.value) {
          last.merged = true;
          last.value *= 2;
          last.absorbed.push(t);
          gained += last.value;
        } else {
          out.push({ tile: t, value: t.value, merged: false, absorbed: [] });
        }
      }

      for (var k = 0; k < out.length; k++) {
        var o = out[k];
        var cell = cells[k];
        if (o.tile.row !== cell.r || o.tile.col !== cell.c || o.merged || o.absorbed.length) {
          moved = true;
        }
        setTilePos(o.tile, cell.r, cell.c);
        for (var a = 0; a < o.absorbed.length; a++) {
          var absorbedTile = o.absorbed[a];
          if (absorbedTile.row !== cell.r || absorbedTile.col !== cell.c) moved = true;
          setTilePos(absorbedTile, cell.r, cell.c);
          absorbedTile.el.style.zIndex = '1';
        }
        o.tile.value = o.value;
        next[cell.r][cell.c] = o.tile;
        if (o.merged) merges.push(o);
      }
    }

    if (!moved) {
      return;
    }

    grid = next;
    busy = true;

    if (gained > 0) {
      score += gained;
      if (score > best) {
        best = score;
        try {
          localStorage.setItem(BEST_KEY, String(best));
        } catch (e) {}
      }
      updateScore();
    }

    window.setTimeout(function () {
      for (var m = 0; m < merges.length; m++) {
        var o = merges[m];
        for (var a = 0; a < o.absorbed.length; a++) {
          if (o.absorbed[a].el && o.absorbed[a].el.parentNode) {
            o.absorbed[a].el.parentNode.removeChild(o.absorbed[a].el);
          }
        }
        paintTile(o.tile);
        pop(o.tile.el);
      }

      spawnTile();

      var maxValue = 0;
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          if (grid[r][c] && grid[r][c].value > maxValue) maxValue = grid[r][c].value;
        }
      }

      if (maxValue >= TARGET && !reachedTarget) {
        reachedTarget = true;
        busy = false;
        showOverlay(
          'win',
          '目标达成',
          '你合出了 ' + TARGET + '！',
          '本局得分 ' + score + ' 分。可以继续挑战 4096 或更高数字。',
          '继续挑战',
          '再来一局'
        );
        return;
      }

      busy = false;
      checkGameOver();
    }, ANIM_MS);
  }

  /* ---------- 输入 ---------- */

  var DIRS = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
    a: 'left',
    A: 'left',
    d: 'right',
    D: 'right',
    w: 'up',
    W: 'up',
    s: 'down',
    S: 'down'
  };

  document.addEventListener('keydown', function (e) {
    var dir = DIRS[e.key];
    if (dir) {
      e.preventDefault();
      move(dir);
      return;
    }
    if ((e.key === 'r' || e.key === 'R') && !e.metaKey && !e.ctrlKey) {
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      newGame();
    }
  });

  boardWrap.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('button, .overlay')) return;
    swipeStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    try {
      boardWrap.setPointerCapture(e.pointerId);
    } catch (err) {}
  });

  boardWrap.addEventListener('pointerup', function (e) {
    if (!swipeStart) return;
    var dx = e.clientX - swipeStart.x;
    var dy = e.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      move(dx > 0 ? 'right' : 'left');
    } else {
      move(dy > 0 ? 'down' : 'up');
    }
  });

  boardWrap.addEventListener('pointercancel', function () {
    swipeStart = null;
  });

  ovPrimary.addEventListener('click', function () {
    if (overlayMode === 'win') {
      hideOverlay();
    } else if (overlayMode === 'over') {
      newGame();
    }
  });

  ovSecondary.addEventListener('click', function () {
    newGame();
  });

  newBtn.addEventListener('click', newGame);

  newGame();
})();
