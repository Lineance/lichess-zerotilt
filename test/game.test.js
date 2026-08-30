'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

require('../lib/game.js');
const G = globalThis.LichessBanner;

function gameField(o) {
  const g = {
    id: o.gameId,
    variant: { key: o.variant || 'standard', name: 'Standard', short: 'Std' },
    speed: o.speed || 'blitz',
    perf: o.speed || 'blitz',
    rated: o.rated === true,
    source: o.source || 'lobby',
    createdAt: 1787923883081,
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    turns: o.turns || 20,
    status: { id: o.statusId, name: o.statusName },
  };
  if (o.winner) g.winner = o.winner;
  g.player = 'white';
  g.lastMove = 'a1g7';
  g.opening = { eco: 'A00', name: "Van't Kruijs Opening" };
  return g;
}

function participant(o) {
  return {
    color: o.color,
    name: null,
    user: { id: o.username.toLowerCase(), username: o.username, perfs: {}, online: true },
    rating: 1500,
  };
}

function makeRoundHtml(o) {
  const round = {
    game: gameField(o),
    clock: null,
    correspondence: null,
    player: participant(o.my || { color: 'black', username: 'Lensit' }),
    opponent: participant(o.opp || { color: 'white', username: 'Rival' }),
    spectator: !!o.spectator,
  };
  return (
    '<!doctype html><html><head><script>\nwindow.lichess = ' +
    JSON.stringify({ round: { data: round } }) +
    ';\n</script></head><body data-user="Lensit"></body></html>'
  );
}

test('ongoing game parses and is active, not countable yet', () => {
  const html = makeRoundHtml({ gameId: 'pem561I3', statusId: 20, statusName: 'started' });
  const info = G.parseRound(html);
  assert.ok(info);
  assert.strictEqual(info.gameId, 'pem561I3');
  assert.strictEqual(info.statusId, 20);
  assert.strictEqual(info.statusName, 'started');
  assert.strictEqual(info.winner, null);
  const t = G.interpret(info, 'Lensit');
  assert.ok(t.isMine);
  assert.strictEqual(t.myColor, 'black');
  assert.strictEqual(t.active, true);
  assert.strictEqual(t.finished, false);
  assert.strictEqual(t.countable, false);
  assert.strictEqual(t.result, null);
});

test('finished mate where we win -> win', () => {
  const html = makeRoundHtml({
    gameId: 'abc12345',
    statusId: 30,
    statusName: 'mate',
    winner: 'black',
  });
  const t = G.interpret(G.parseRound(html), 'Lensit');
  assert.strictEqual(t.result, 'win');
  assert.ok(t.countable);
});

test('finished resign where we lose -> loss', () => {
  const html = makeRoundHtml({
    gameId: 'abc12345',
    statusId: 31,
    statusName: 'resign',
    winner: 'white',
  });
  const t = G.interpret(G.parseRound(html), 'Lensit');
  assert.strictEqual(t.result, 'loss');
});

test('drawn game without winner -> draw', () => {
  const html = makeRoundHtml({ gameId: 'abc12345', statusId: 34, statusName: 'drawn', winner: null });
  const t = G.interpret(G.parseRound(html), 'lensit');
  assert.strictEqual(t.result, 'draw');
  assert.strictEqual(t.decisive, false);
});

test('outoftime decisive counts', () => {
  const html = makeRoundHtml({
    gameId: 'abc12345',
    statusId: 35,
    statusName: 'outoftime',
    winner: 'black',
  });
  const t = G.interpret(G.parseRound(html), 'Lensit');
  assert.strictEqual(t.result, 'win');
});

test('aborted game does not count', () => {
  const html = makeRoundHtml({ gameId: 'abc12345', statusId: 25, statusName: 'aborted', winner: null });
  const t = G.interpret(G.parseRound(html), 'Lensit');
  assert.ok(!t.active);
  assert.ok(t.skipped);
  assert.ok(!t.countable);
  assert.strictEqual(t.result, null);
});

test('username matching is case-insensitive', () => {
  const html = makeRoundHtml({ gameId: 'abc12345', statusId: 31, statusName: 'resign', winner: 'white' });
  const t = G.interpret(G.parseRound(html), 'lensit');
  assert.ok(t.isMine);
  assert.strictEqual(t.result, 'loss');
});

test('our user playing white via opponent match', () => {
  const html = makeRoundHtml({
    gameId: 'abc12345',
    statusId: 31,
    statusName: 'resign',
    winner: 'black',
    my: { color: 'white', username: 'Rival' },
    opp: { color: 'black', username: 'Lensit' },
  });
  const t = G.interpret(G.parseRound(html), 'Lensit');
  assert.ok(t.isMine);
  assert.strictEqual(t.myColor, 'black');
  assert.strictEqual(t.result, 'win');
});

test('spectating someone else\u2019s game never counts', () => {
  const html = makeRoundHtml({
    gameId: 'abc12345',
    statusId: 31,
    statusName: 'resign',
    winner: 'white',
    my: { color: 'white', username: 'Alice' },
    opp: { color: 'black', username: 'Bob' },
    spectator: true,
  });
  const t = G.interpret(G.parseRound(html), 'Lensit');
  assert.ok(!t.isMine);
  assert.ok(!t.countable);
  assert.strictEqual(t.result, null);
});

test('unknown myName means never mine', () => {
  const html = makeRoundHtml({ gameId: 'abc12345', statusId: 31, statusName: 'resign', winner: 'black' });
  const t = G.interpret(G.parseRound(html), null);
  assert.ok(!t.isMine);
});

test('non-round page returns null', () => {
  const html = '<html><head><title>Lichess</title></head><body></body></html>';
  assert.strictEqual(G.parseRound(html), null);
});

test('real captured finished-game snippet parses (resign, winner black)', () => {
  const snippet =
    '"game":' +
    JSON.stringify({
      id: '4Klso2lR',
      variant: { key: 'standard', name: 'Standard', short: 'Std' },
      speed: 'rapid',
      perf: 'rapid',
      rated: true,
      source: 'lobby',
      createdAt: 1787900000000,
      fen: 'rnbq1k1r/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQ1KNR w - - 0 1',
      turns: 42,
      status: { id: 31, name: 'resign' },
      winner: 'black',
    }) +
    ',"clock":null,"correspondence":null,"player":' +
    JSON.stringify({ color: 'white', name: null, user: { id: 'shroshani', username: 'shroshani', perfs: {}, online: false }, rating: 1500 }) +
    ',"opponent":' +
    JSON.stringify({ color: 'black', name: null, user: { id: 'lensit', username: 'Lensit', perfs: {}, online: true }, rating: 1500 });
  const html = '<script>window.lichess = {"round":{"data":' + snippet + '}};</script>';
  const info = G.parseRound(html);
  assert.strictEqual(info.statusId, 31);
  assert.strictEqual(info.winner, 'black');
  assert.strictEqual(info.player.username, 'shroshani');
  assert.strictEqual(info.opponent.username, 'Lensit');
  const t = G.interpret(info, 'Lensit');
  assert.ok(t.isMine);
  assert.strictEqual(t.myColor, 'black');
  assert.strictEqual(t.result, 'win');
});