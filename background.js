'use strict';

importScripts('lib/state.js', 'lib/game.js');
const S = globalThis.LichessBanner;

const BLOCK_RULE_ID = 1;
const ALARM_RESET = 'midnight-reset';

function blockRule() {
  return [
    {
      id: BLOCK_RULE_ID,
      priority: 1,
      action: { type: 'redirect', redirect: { extensionPath: '/blocked.html' } },
      condition: {
        urlFilter: '||lichess.org/',
        resourceTypes: ['main_frame'],
      },
    },
  ];
}

async function blockNow() {
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [BLOCK_RULE_ID],
    addRules: blockRule(),
  });
}

async function unblock() {
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [BLOCK_RULE_ID] });
}

function scheduleReset() {
  chrome.alarms.create(ALARM_RESET, { when: S.nextMidnight().getTime() });
}

async function reconcile() {
  const { state } = await chrome.storage.local.get('state');
  let s = state || S.initialState();
  let needWrite = !state;
  if (S.newDayNeeded(s)) {
    s = S.resetForNewDay(s);
    needWrite = true;
  }
  if (needWrite) await chrome.storage.local.set({ state: s });

  const wantBlock = S.isBlocked(s);
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  const hasRule = rules.some((r) => r.id === BLOCK_RULE_ID);
  if (wantBlock && !hasRule) await blockNow();
  else if (!wantBlock && hasRule) await unblock();

  const alarm = await chrome.alarms.get(ALARM_RESET);
  if (!alarm) scheduleReset();
  return s;
}

async function getUserName() {
  const { userName } = await chrome.storage.local.get('userName');
  return userName || null;
}

async function kickAllLichessTabs() {
  const tabs = await chrome.tabs.query({
    url: ['https://lichess.org/*', 'https://*.lichess.org/*'],
  });
  await Promise.all(
    tabs.map((t) => chrome.tabs.sendMessage(t.id, { type: 'kick' }).catch(() => {}))
  );
}

let queue = Promise.resolve();
function enqueue(fn) {
  const p = queue.then(fn);
  queue = p.catch(() => {});
  return p;
}

async function handleMessage(msg) {
  if (!msg || typeof msg !== 'object') return { ok: false };
  if (msg.type === 'ident' && msg.username) {
    await chrome.storage.local.set({ userName: msg.username });
    return { ok: true };
  }
  if (msg.type === 'getState') {
    const s = await reconcile();
    return { state: s, userName: await getUserName() };
  }
  if (msg.type === 'result') {
    const s = await reconcile();
    const next = S.applyResult(s, msg.result, new Date(), msg.gameId);
    await chrome.storage.local.set({ state: next });
    const locked = S.isBlocked(next);
    if (locked) {
      await blockNow();
      await kickAllLichessTabs();
    } else {
      await unblock();
    }
    return { locked: locked, state: next };
  }
  return { ok: false };
}

chrome.runtime.onStartup.addListener(() => {
  reconcile().catch(() => {});
});

chrome.runtime.onInstalled.addListener(() => {
  reconcile().catch(() => {});
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== ALARM_RESET) return;
  reconcile().catch(() => {});
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  enqueue(() => handleMessage(msg))
    .then(sendResponse)
    .catch((e) => {
      console.error('background handler error', e);
      sendResponse({ ok: false });
    });
  return true;
});