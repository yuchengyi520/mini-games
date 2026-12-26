(function () {
  'use strict';

  /* ---------- 日期与更新天数 ---------- */
  var LAUNCH = new Date(2026, 11, 26); // 2026-12-26 首发
  var now = new Date();
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var days = Math.floor((today - LAUNCH) / 86400000) + 1;
  if (!(days >= 1)) days = 1;

  var pad = function (n) {
    return n < 10 ? '0' + n : '' + n;
  };

  var dateEl = document.getElementById('today-date');
  if (dateEl) {
    dateEl.textContent = now.getFullYear() + '.' + pad(now.getMonth() + 1) + '.' + pad(now.getDate());
  }

  var dayEl = document.getElementById('day-count');
  if (dayEl) {
    dayEl.textContent = '连续更新第 ' + days + ' 天';
  }

  var countEl = document.getElementById('game-count');
  if (countEl) {
    var cards = document.querySelectorAll('.games-grid .game-card');
    if (cards.length) countEl.textContent = String(cards.length);
  }
})();
