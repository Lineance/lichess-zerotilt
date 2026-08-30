(function (global, factory) {
  const ns = (global.LichessBanner = global.LichessBanner || {});
  factory(ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (ns) {
  'use strict';

  const FINISHED_MIN_STATUS_ID = 30;
  const SKIP_STATUS_NAMES = ['aborted', 'noStart'];

  function extractBalanced(text, fromIdx) {
    const open = text.indexOf('{', fromIdx);
    if (open === -1) return null;
    let depth = 0;
    for (let i = open; i < text.length; i++) {
      const c = text[i];
      if (c === '{') depth += 1;
      else if (c === '}') {
        depth -= 1;
        if (depth === 0) return text.slice(open, i + 1);
      }
    }
    return null;
  }

  function keyIndex(text, key) {
    const start = text.indexOf('"' + key + '":');
    if (start === -1) return -1;
    return start + key.length + 3;
  }

  function keyStr(objText, key) {
    const i = keyIndex(objText, key);
    if (i === -1) return null;
    const m = objText.slice(i).match(/^"([^"]*)"/);
    return m ? m[1] : null;
  }

  function firstMatch(text, re) {
    const m = re.exec(text);
    return m ? m[1] : null;
  }

  function objBlock(text, key) {
    const re = new RegExp('"' + key + '":', 'g');
    let m;
    while ((m = re.exec(text))) {
      let idx = m.index + m[0].length;
      while (idx < text.length && (text[idx] === ' ' || text[idx] === '\n')) idx += 1;
      if (text[idx] === '{') return extractBalanced(text, idx);
      re.lastIndex = idx;
    }
    return null;
  }

  function participant(text, key) {
    const block = objBlock(text, key);
    if (!block) return null;
    const color = keyStr(block, 'color');
    const username = keyStr(block, 'username');
    return { color: color, username: username };
  }

  function parseRound(html) {
    const gameId = firstMatch(html, /"game":\{"id":"([a-zA-Z0-9]+)"/);
    const statusMatch = /"status":\{"id":(\d+),"name":"([^"]+)"\}/.exec(html);
    if (!gameId || !statusMatch) return null;
    const statusId = parseInt(statusMatch[1], 10);
    const statusName = statusMatch[2];
    const winner = firstMatch(html, /"winner":"(white|black)"/);
    const speed = firstMatch(html, /"speed":"([a-zA-Z]+)"/);
    return {
      gameId: gameId,
      statusId: statusId,
      statusName: statusName,
      winner: winner,
      speed: speed || null,
      player: participant(html, 'player'),
      opponent: participant(html, 'opponent'),
    };
  }

  function interpret(info, myName) {
    const lowered = (myName || '').toLowerCase();
    let myColor = null;
    let isMine = false;
    if (info.player && info.player.username && info.player.username.toLowerCase() === lowered) {
      myColor = info.player.color;
      isMine = true;
    } else if (info.opponent && info.opponent.username && info.opponent.username.toLowerCase() === lowered) {
      myColor = info.opponent.color;
      isMine = true;
    }

    const finished = info.statusId >= FINISHED_MIN_STATUS_ID;
    const skipped = SKIP_STATUS_NAMES.indexOf(info.statusName) !== -1;
    const countable = isMine && finished && !skipped;

    let result = null;
    let decisive = false;
    if (countable) {
      decisive = !!info.winner;
      if (decisive) {
        result = info.winner === myColor ? 'win' : 'loss';
      } else {
        result = 'draw';
      }
    }

    return {
      gameId: info.gameId,
      isMine: isMine,
      myColor: myColor,
      active: info.statusId < FINISHED_MIN_STATUS_ID && !skipped,
      finished: finished,
      skipped: skipped,
      countable: countable,
      decisive: decisive,
      result: result,
    };
  }

  ns.FINISHED_MIN_STATUS_ID = FINISHED_MIN_STATUS_ID;
  ns.SKIP_STATUS_NAMES = SKIP_STATUS_NAMES;
  ns.parseRound = parseRound;
  ns.interpret = interpret;
});