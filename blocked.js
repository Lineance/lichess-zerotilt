'use strict';

(() => {
  const S = globalThis.LichessBanner;

  function el(id) {
    return document.getElementById(id);
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  async function fetchState() {
    try {
      const resp = await chrome.runtime.sendMessage({ type: 'getState' });
      return resp && resp.state ? resp.state : null;
    } catch (_e) {
      return null;
    }
  }

  async function render() {
    const state = await fetchState();
    if (!state) return false;
    el('streak').textContent = state.streak;
    el('losses').textContent = state.losses;
    el('wins').textContent = state.wins;
    el('draws').textContent = state.draws;
    return true;
  }

  async function checkUnlocked() {
    const state = await fetchState();
    if (state && !S.isBlocked(state)) {
      location.href = 'https://lichess.org/';
      return true;
    }
    return false;
  }

  function tick() {
    const ms = S.nextMidnight().getTime() - Date.now();
    if (ms <= 0) {
      checkUnlocked();
      return;
    }
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    el('countdown').textContent = pad2(h) + ':' + pad2(m) + ':' + pad2(s);
  }

  render().then((ok) => {
    if (!ok) setTimeout(() => render(), 5000);
  });
  tick();
  setInterval(tick, 1000);
  setInterval(checkUnlocked, 60000);
})();