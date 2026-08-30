'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

require('../lib/state.js');
const S = globalThis.LichessBanner;

test('todayStr formats local YYYY-MM-DD', () => {
  const d = new Date(2026, 7, 29, 23, 59, 59);
  assert.strictEqual(S.todayStr(d), '2026-08-29');
});

test('initialState starts clean', () => {
  const s = S.initialState();
  assert.strictEqual(s.streak, 0);
  assert.strictEqual(s.losses, 0);
  assert.strictEqual(s.wins, 0);
  assert.strictEqual(s.locked, false);
});

test('loss increments streak and stays unlocked below threshold', () => {
  let s = S.initialState();
  s = S.applyResult(s, 'loss');
  assert.strictEqual(s.streak, 1);
  assert.strictEqual(s.locked, false);
});

test('second consecutive loss locks immediately', () => {
  let s = S.initialState();
  s = S.applyResult(s, 'loss');
  s = S.applyResult(s, 'loss');
  assert.strictEqual(s.streak, 2);
  assert.strictEqual(s.locked, true);
  assert.ok(S.isBlocked(s));
});

test('win resets streak and unlocks', () => {
  let s = S.initialState();
  s = S.applyResult(s, 'loss');
  s = S.applyResult(s, 'loss');
  assert.ok(S.isBlocked(s));
  s = S.applyResult(s, 'win');
  assert.strictEqual(s.streak, 0);
  assert.strictEqual(s.locked, false);
  assert.ok(!S.isBlocked(s));
});

test('draw does not break the streak', () => {
  let s = S.initialState();
  s = S.applyResult(s, 'loss');
  s = S.applyResult(s, 'draw');
  s = S.applyResult(s, 'loss');
  assert.strictEqual(s.streak, 2);
  assert.ok(S.isBlocked(s));
});

test('draw alone never locks', () => {
  let s = S.initialState();
  s = S.applyResult(s, 'draw');
  s = S.applyResult(s, 'draw');
  assert.strictEqual(s.streak, 0);
  assert.ok(!S.isBlocked(s));
});

test('counts tally wins/losses/draws for the day', () => {
  let s = S.initialState();
  s = S.applyResult(s, 'win');
  s = S.applyResult(s, 'loss');
  s = S.applyResult(s, 'draw');
  assert.strictEqual(s.wins, 1);
  assert.strictEqual(s.losses, 1);
  assert.strictEqual(s.draws, 1);
});

test('a new day resets streak and lock', () => {
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 5);
  let s = S.initialState(now);
  s = S.applyResult(s, 'loss');
  s = S.applyResult(s, 'loss');
  assert.ok(S.isBlocked(s));
  assert.ok(S.newDayNeeded(s, tomorrow));
  s = S.applyResult(s, 'loss', tomorrow);
  assert.strictEqual(s.day, S.todayStr(tomorrow));
  assert.strictEqual(s.streak, 1);
  assert.ok(!S.isBlocked(s));
});

test('resetForNewDay wipes everything', () => {
  const d = new Date(2026, 7, 30, 0, 5);
  const s = S.resetForNewDay(S.applyResult(S.initialState(), 'loss'), d);
  assert.deepStrictEqual(s, S.initialState(d));
});

test('nextMidnight returns local 00:00 and ff. day', () => {
  const d = new Date(2026, 7, 29, 15, 30);
  const m = S.nextMidnight(d);
  assert.strictEqual(m.getFullYear(), 2026);
  assert.strictEqual(m.getMonth(), 7);
  assert.strictEqual(m.getDate(), 30);
  assert.strictEqual(m.getHours(), 0);
  assert.strictEqual(m.getMinutes(), 0);
});

test('block persists across further losses and is not re-triggered', () => {
  let s = S.initialState();
  s = S.applyResult(s, 'loss');
  s = S.applyResult(s, 'loss');
  s = S.applyResult(s, 'loss');
  assert.strictEqual(s.streak, 3);
  assert.ok(S.isBlocked(s));
});

test('same gameId dedup: repeated report does not double count', () => {
  const today = new Date();
  let s = S.initialState();
  s = S.applyResult(s, 'loss', undefined, 'game-1');
  s = S.applyResult(s, 'loss', undefined, 'game-1');
  assert.strictEqual(s.streak, 1);
  assert.strictEqual(s.losses, 1);
  assert.ok(!S.isBlocked(s));
});

test('draw duplicate with same gameId is counted once', () => {
  let s = S.initialState();
  s = S.applyResult(s, 'draw', undefined, 'game-d');
  s = S.applyResult(s, 'draw', undefined, 'game-d');
  assert.strictEqual(s.draws, 1);
});

test('two different gameIds both count and lock on second loss', () => {
  let s = S.initialState();
  s = S.applyResult(s, 'loss', undefined, 'game-1');
  s = S.applyResult(s, 'draw', undefined, 'game-d');
  s = S.applyResult(s, 'loss', undefined, 'game-2');
  assert.strictEqual(s.streak, 2);
  assert.strictEqual(s.losses, 2);
  assert.strictEqual(s.draws, 1);
  assert.ok(S.isBlocked(s));
});

test('same gameId on a new day counts again', () => {
  const d1 = new Date(2026, 7, 29, 23, 30);
  const d2 = new Date(2026, 7, 30, 0, 5);
  let s = S.initialState(d1);
  s = S.applyResult(s, 'loss', d1, 'game-x');
  s = S.applyResult(s, 'loss', d2, 'game-x');
  assert.strictEqual(s.day, '2026-08-30');
  assert.strictEqual(s.streak, 1);
});