'use strict';

(() => {
  const S = globalThis.LichessBanner;

  const POLL_MS = 5000;
  const POLL_MS_CORRESPONDENCE = 30000;
  const POLL_MAX_MS = 60000;

  let myName = null;
  let reported = false;
  let pollTimer = null;
  let pollingActive = false;
  let pollStep = POLL_MS;

  function userNameFromPage() {
    if (document.body && document.body.dataset && document.body.dataset.user) {
      return document.body.dataset.user;
    }
    const candidates = [
      '#user_tag a.user-link',
      '#user_tag a',
      '#top a[href^="/@/"]',
      'a.user-link[href^="/@/"]',
    ];
    for (const sel of candidates) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const m = (el.getAttribute('href') || '').match(/\/@\/([\w-]+)/);
      if (m) return m[1];
    }
    return null;
  }

  function isGamePath() {
    return /^\/([a-zA-Z0-9]{8})(?:\/(white|black))?$/.test(location.pathname);
  }

  function redirectToBlocked() {
    location.replace(chrome.runtime.getURL('blocked.html'));
  }

  function stopPolling() {
    pollingActive = false;
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = null;
  }

  function schedulePoll(ms) {
    if (reported || !pollingActive || document.hidden) return;
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = setTimeout(pollOnce, ms);
  }

  async function applyResult(result, gameId) {
    reported = true;
    stopPolling();
    let resp = null;
    try {
      resp = await chrome.runtime.sendMessage({ type: 'result', result: result, gameId: gameId });
    } catch (_e) {
      return;
    }
    if (resp && resp.locked) redirectToBlocked();
  }

  async function pollOnce() {
    if (reported || document.hidden) return;
    let html;
    try {
      const res = await fetch(location.pathname, {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        schedulePoll(Math.min(pollStep * 2, POLL_MAX_MS));
        return;
      }
      html = await res.text();
    } catch (_e) {
      schedulePoll(Math.min(pollStep * 2, POLL_MAX_MS));
      return;
    }

    pollStep = POLL_MS;

    const info = S.parseRound(html);
    if (!info) {
      stopPolling();
      return;
    }

    const t = S.interpret(info, myName);
    if (!t.isMine) {
      stopPolling();
      return;
    }

    if (t.countable && t.result) {
      await applyResult(t.result, info.gameId);
      return;
    }

    if (!t.active) {
      stopPolling();
      return;
    }

    schedulePoll(info.speed === 'correspondence' ? POLL_MS_CORRESPONDENCE : POLL_MS);
  }

  async function init() {
    const pageName = userNameFromPage();
    if (pageName) {
      myName = pageName;
      try {
        await chrome.runtime.sendMessage({ type: 'ident', username: pageName });
      } catch (_e) {
        /* service worker may be asleep; retried on next interaction */
      }
    }

    try {
      const resp = await chrome.runtime.sendMessage({ type: 'getState' });
      if (resp && resp.state && S.isBlocked(resp.state)) {
        redirectToBlocked();
        return;
      }
      if (resp && resp.userName && !myName) myName = resp.userName;
    } catch (_e) {
      return;
    }

    if (isGamePath() && myName) {
      pollingActive = true;
      schedulePoll(POLL_MS);
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'kick') redirectToBlocked();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && pollingActive && !reported && pollTimer === null) {
      schedulePoll(0);
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();