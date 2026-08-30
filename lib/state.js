(function (global, factory) {
  const ns = (global.LichessBanner = global.LichessBanner || {});
  factory(ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (ns) {
  'use strict';

  const THRESHOLD = 2;
  const LOCK_REASON_LOSS_STREAK = 'loss_streak';

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function todayStr(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function initialState(d) {
    d = d || new Date();
    return {
      day: todayStr(d),
      streak: 0,
      locked: false,
      lockReason: null,
      wins: 0,
      losses: 0,
      draws: 0,
      lastGameId: null,
      lastGameDay: todayStr(d),
    };
  }

  function nextMidnight(d) {
    d = d || new Date();
    const m = new Date(d);
    m.setHours(24, 0, 0, 0);
    return m;
  }

  function resetForNewDay(state, d) {
    return initialState(d);
  }

  function newDayNeeded(state, d) {
    return state.day !== todayStr(d);
  }

  function applyResult(state, result, d, gameId) {
    d = d || new Date();
    let s = Object.assign({}, state);
    if (newDayNeeded(s, d)) s = initialState(d);
    if (gameId && s.lastGameId === gameId && s.lastGameDay === todayStr(d)) {
      return s;
    }
    if (result === 'win') {
      s.wins += 1;
      s.streak = 0;
      s.locked = false;
      s.lockReason = null;
    } else if (result === 'loss') {
      s.losses += 1;
      s.streak += 1;
      if (s.streak >= THRESHOLD) {
        s.locked = true;
        s.lockReason = LOCK_REASON_LOSS_STREAK;
      }
    } else if (result === 'draw') {
      s.draws += 1;
    }
    s.lastGameId = gameId || null;
    s.lastGameDay = todayStr(d);
    return s;
  }

  function isBlocked(state) {
    return state.locked && state.streak >= THRESHOLD;
  }

  ns.THRESHOLD = THRESHOLD;
  ns.LOCK_REASON_LOSS_STREAK = LOCK_REASON_LOSS_STREAK;
  ns.todayStr = todayStr;
  ns.initialState = initialState;
  ns.nextMidnight = nextMidnight;
  ns.resetForNewDay = resetForNewDay;
  ns.newDayNeeded = newDayNeeded;
  ns.applyResult = applyResult;
  ns.isBlocked = isBlocked;
});