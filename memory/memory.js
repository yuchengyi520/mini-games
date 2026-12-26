(function () {
  'use strict';

  var board = document.getElementById('board');
  var movesEl = document.getElementById('moves');
  var timeEl = document.getElementById('time');
  var bestEl = document.getElementById('best');
  var progressText = document.getElementById('progressText');
  var dots = Array.prototype.slice.call(document.querySelectorAll('#dots .dot'));
  var overlay = document.getElementById('overlay');
  var ovText = document.getElementById('ovText');
  var playAgainBtn = document.getElementById('playAgainBtn');
  var restartBtn = document.getElementById('restartBtn');

  var SYMBOLS = ['🍓', '🍀', '🌙', '🎈', '🚀', '🐳', '🎧', '🌵'];
  var PAIRS = SYMBOLS.length;
  var COLUMNS = 4;
  var MATCH_DELAY = 420;
  var MISMATCH_DELAY = 850;
  var BEST_KEY = 'daily-mini-games:memory:best';

  var first = null;
  var second = null;
  var lock = false;
  var moves = 0;
  var matched = 0;
  var started = false;
  var startTime = 0;
  var timerId = null;
  var lastResult = null;
  var gameId = 0;

  var best = null;
  try {
    var raw = localStorage.getItem(BEST_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed.moves === 'number' && typeof parsed.time === 'number') {
        best = parsed;
      }
    }
  } catch (e) {
    best = null;
  }

  /* ---------- 工具 ---------- */

  function pad(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function formatTime(ms) {
    var total = Math.floor(ms / 1000);
    var m = Math.floor(total / 60);
    var s = total % 60;
    return pad(m) + ':' + pad(s);
  }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function updateHud() {
    movesEl.textContent = String(moves);
    progressText.textContent = '已配对 ' + matched + ' / ' + PAIRS;
    dots.forEach(function (dot, i) {
      dot.classList.toggle('on', i < matched);
    });
    bestEl.textContent = best ? best.moves + ' 步' : '—';
  }

  function updateTimer() {
    if (!started) return;
    timeEl.textContent = formatTime(Date.now() - startTime);
  }

  function stopTimer() {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    started = true;
    startTime = Date.now();
    timeEl.textContent = '00:00';
    timerId = window.setInterval(updateTimer, 250);
  }

  /* ---------- 建立棋盘 ---------- */

  function buildCard(symbol, index) {
    var card = document.createElement('button');
    card.type = 'button';
    card.className = 'card';
    card.dataset.symbol = symbol;
    card.dataset.index = String(index);
    card.setAttribute('aria-label', '第 ' + (index + 1) + ' 张卡片，未翻开');
    card.innerHTML =
      '<span class="card-inner">' +
      '<span class="card-face card-back" aria-hidden="true">?</span>' +
      '<span class="card-face card-front" aria-hidden="true">' + symbol + '</span>' +
      '</span>';
    card.addEventListener('click', function () {
      onCardClick(card);
    });
    return card;
  }

  function newGame() {
    stopTimer();
    gameId += 1;
    board.innerHTML = '';
    first = null;
    second = null;
    lock = false;
    moves = 0;
    matched = 0;
    started = false;
    lastResult = null;

    var deck = [];
    for (var i = 0; i < PAIRS; i++) {
      deck.push(SYMBOLS[i]);
      deck.push(SYMBOLS[i]);
    }
    shuffle(deck);

    deck.forEach(function (symbol, index) {
      board.appendChild(buildCard(symbol, index));
    });

    overlay.classList.add('is-hidden');
    timeEl.textContent = '00:00';
    updateHud();
  }

  /* ---------- 翻牌逻辑 ---------- */

  function flipUp(card) {
    card.classList.remove('is-matched', 'is-wrong');
    card.classList.add('is-flipped');
    card.setAttribute('aria-label', '第 ' + (Number(card.dataset.index) + 1) + ' 张卡片，图案 ' + card.dataset.symbol);
  }

  function flipDown(card) {
    card.classList.remove('is-flipped', 'is-wrong');
    card.setAttribute('aria-label', '第 ' + (Number(card.dataset.index) + 1) + ' 张卡片，未翻开');
  }

  function onCardClick(card) {
    if (lock) return;
    if (card.classList.contains('is-matched') || card.classList.contains('is-flipped')) return;
    if (!started) startTimer();

    flipUp(card);

    if (!first) {
      first = card;
      return;
    }

    second = card;
    moves += 1;
    updateHud();
    lock = true;

    var gen = gameId;
    if (first.dataset.symbol === second.dataset.symbol) {
      window.setTimeout(function () {
        if (gen === gameId) handleMatch();
      }, MATCH_DELAY);
    } else {
      window.setTimeout(function () {
        if (gen === gameId) handleMismatch();
      }, MISMATCH_DELAY);
    }
  }

  function handleMatch() {
    first.classList.add('is-matched');
    second.classList.add('is-matched');
    first.classList.remove('is-flipped');
    second.classList.remove('is-flipped');
    first.disabled = true;
    second.disabled = true;
    first.setAttribute('aria-label', '已配对 ' + first.dataset.symbol);
    second.setAttribute('aria-label', '已配对 ' + second.dataset.symbol);
    matched += 1;
    first = null;
    second = null;
    lock = false;
    updateHud();

    if (matched === PAIRS) {
      win();
    }
  }

  function handleMismatch() {
    flipDown(first);
    flipDown(second);
    first = null;
    second = null;
    lock = false;
  }

  /* ---------- 胜利 ---------- */

  function win() {
    stopTimer();
    var elapsed = Date.now() - startTime;
    timeEl.textContent = formatTime(elapsed);
    lastResult = { moves: moves, time: elapsed };

    var isNewBest = false;
    if (!best || moves < best.moves || (moves === best.moves && elapsed < best.time)) {
      best = { moves: moves, time: elapsed };
      isNewBest = true;
      try {
        localStorage.setItem(BEST_KEY, JSON.stringify(best));
      } catch (e) {}
    }
    updateHud();

    var text = '用时 ' + formatTime(elapsed) + ' · 共 ' + moves + ' 步。';
    if (isNewBest) {
      text += '刷新了个人最佳纪录，厉害！';
    } else {
      text += '个人最佳：' + best.moves + ' 步 · ' + formatTime(best.time) + '。';
    }
    ovText.textContent = text;
    overlay.classList.remove('is-hidden');
  }

  playAgainBtn.addEventListener('click', newGame);
  restartBtn.addEventListener('click', newGame);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stopTimer();
    } else if (started && matched < PAIRS) {
      timerId = window.setInterval(updateTimer, 250);
    }
  });

  newGame();
})();
