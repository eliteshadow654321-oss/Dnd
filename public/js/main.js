import { store, emit, on, currentScene } from './store.js';
import { socket, request, send } from './net.js';
import { createBoard } from './board.js';
import { $, $$, esc, toast, initials, modal } from './util.js';
import { initSidebar, renderChatMessage } from './sidebar.js';
import { initBuildPanel } from './buildpanel.js';
import { initTokenCard } from './tokencard.js';
import { HEROES } from './shared/bestiary.js';
import { initGmTools, showHandout, setSession } from './gmtools.js';
import { initToolOptions } from './toolopts.js';
import { setSound, soundOn, setVolume, getVolume, SOUND_LABELS } from './ambience.js';
import { joinVoice, leaveVoice, setMuted, isMuted } from './voice.js';
import { talkTo } from './tokencard.js';
import { initJournal } from './journal.js';
import { initAreaDialog } from './areadialog.js';
import { openBuilder } from './builder.js';
import { throwDice } from './dice3d.js';
import { savedChars, saveChar, removeChar, charSummary, downloadChar } from './savedchars.js';

// ---------------------------------------------------------------- identity
const LS = {
  get: (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(`emberhold:${k}`)) ?? d;
    } catch {
      return d;
    }
  },
  set: (k, v) => localStorage.setItem(`emberhold:${k}`, JSON.stringify(v)),
};
let playerId = LS.get('playerId');
if (!playerId) {
  playerId = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now();
  LS.set('playerId', playerId);
}
const tables = LS.get('tables', {}); // code -> {name, gmKey?, lastName}

function rememberTable(code, data) {
  tables[code] = { ...tables[code], ...data, seen: Date.now() };
  LS.set('tables', tables);
}

// ---------------------------------------------------------------- lobby
function lobbyEmbers() {
  const box = $('.embers');
  for (let i = 0; i < 26; i++) {
    const e = document.createElement('i');
    e.style.left = `${Math.random() * 100}%`;
    e.style.animationDuration = `${7 + Math.random() * 9}s`;
    e.style.animationDelay = `${-Math.random() * 12}s`;
    e.style.setProperty('--drift', `${(Math.random() - 0.5) * 160}px`);
    e.style.transform = `scale(${0.5 + Math.random()})`;
    box.append(e);
  }
}

function showLobby() {
  $('#lobby').hidden = false;
  $('#table').hidden = true;
  const lastName = LS.get('name', '');
  $$('input[name=name]').forEach((i) => (i.value = lastName));
  const hashCode = location.hash.replace('#', '').toUpperCase();
  if (hashCode) {
    showMode('player');
    $('#join-form [name=code]').value = hashCode;
    $('#join-form [name=name]').focus();
  }
  renderMyChars();
  const list = Object.entries(tables).sort((a, b) => b[1].seen - a[1].seen).slice(0, 6);
  $('#recent').hidden = !list.length;
  $('#recent ul').innerHTML = list
    .map(([code, t]) => `<li><span class="name">${esc(t.name || code)}</span>${t.gmKey ? '<span class="badge">GM</span>' : ''}
      <code class="muted">${code}</code><button class="btn small" data-code="${code}">Open</button></li>`)
    .join('');
}

$('#recent').addEventListener('click', (e) => {
  const code = e.target.closest('[data-code]')?.dataset.code;
  if (!code) return;
  const name = LS.get('name', '') || tables[code]?.lastName;
  if (!name) {
    showMode('player');
    $('#join-form [name=code]').value = code;
    $('#join-form [name=name]').focus();
    return;
  }
  join(code, name);
});

// ---- main menu: solo, player or DM, each opens its own form
function showMode(mode) {
  $$('#play-choices .choice').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
  $('#play-forms').hidden = !mode;
  $$('#play-forms form').forEach((f) => (f.hidden = f.dataset.mode !== mode));
  if (!mode) return;
  const form = $(`#play-forms form[data-mode=${mode}]`);
  const first = [...form.querySelectorAll('input')].find((i) => !i.value) || form.querySelector('button[type=submit]');
  first?.focus({ preventScroll: true });
  form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
$('#play-choices').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (b) showMode(b.classList.contains('on') ? null : b.dataset.mode);
});
$('#play-forms').addEventListener('click', (e) => {
  if (!e.target.closest('[data-back]')) return;
  showMode(null);
  $('#play-choices .choice')?.focus({ preventScroll: true });
});

// ---- build a character from the menu: kept in this browser for any table
$('#lobby-build-btn').addEventListener('click', () =>
  openBuilder((data) => {
    saveChar(data);
    renderMyChars();
  }, 'Saved in this browser. Add them from the Party tab at any table.'),
);
function renderMyChars() {
  const list = savedChars();
  $('#my-chars').hidden = !list.length;
  $('#join-chars-note').hidden = !list.length;
  $('#my-chars ul').innerHTML = list
    .map((c) => `<li><span class="name">${esc(c.name || 'Unnamed')} <span class="sub">${esc(charSummary(c))}</span></span>
      <button class="btn small" data-char-dl="${esc(c.savedId)}" title="Save this character as a file">Download</button>
      <button class="btn small" data-char-del="${esc(c.savedId)}" title="Take off this list in this browser">Forget</button></li>`)
    .join('');
}
$('#my-chars').addEventListener('click', async (e) => {
  const dl = e.target.closest('[data-char-dl]')?.dataset.charDl;
  const del = e.target.closest('[data-char-del]')?.dataset.charDel;
  const c = savedChars().find((x) => x.savedId === (dl || del));
  if (!c) return;
  if (dl) return downloadChar(c);
  const ok = await modal(`<h2>Forget ${esc(c.name || 'this character')}?</h2><p class="muted">They'll be taken off this browser's list. Download them first if you want to keep a copy.</p>
    <div class="actions"><button class="btn" value="cancel">Keep</button><button class="btn danger" value="ok">Forget</button></div>`);
  if (!ok) return;
  removeChar(c.savedId);
  renderMyChars();
});

// restore a table from a backup file: it comes back as a new table, with you as its GM
$('#restore-btn').addEventListener('click', () => $('#restore-file').click());
$('#restore-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  $('#lobby-error').textContent = '';
  const btn = $('#restore-btn');
  btn.disabled = true;
  btn.textContent = 'Restoring…';
  try {
    const res = await fetch('/api/restore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: await file.text() });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'That backup could not be restored.');
    rememberTable(body.code, { gmKey: body.gmKey, name: body.name });
    const name = LS.get('name', '') || 'Game Master';
    join(body.code, name);
  } catch (err) {
    $('#lobby-error').textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = '⬆ Restore a table from a backup';
  }
});

$('#create-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const name = f.get('name').trim();
  if (!name) return;
  LS.set('name', name);
  const res = await request('table:create', { name: f.get('table').trim() || 'Our adventure' });
  if (!res?.ok) return ($('#lobby-error').textContent = 'Could not create a table. Try again?');
  rememberTable(res.code, { gmKey: res.gmKey, name: f.get('table').trim() || 'Our adventure' });
  join(res.code, name);
});

// ---- solo
const soloPick = new Set(['fighter']);
let soloDiff = 'normal';
function renderHeroes() {
  $('#hero-pick').innerHTML = HEROES.map((h) => `<button type="button" class="hero ${soloPick.has(h.key) ? 'on' : ''}" data-hero="${h.key}">
      <b>${esc(h.title)}</b><small>${esc(h.blurb)}</small><span class="stats">${h.hp} HP · AC ${h.ac}</span></button>`).join('');
}
renderHeroes();
$('#hero-pick').addEventListener('click', (e) => {
  const k = e.target.closest('[data-hero]')?.dataset.hero;
  if (!k) return;
  if (soloPick.has(k)) {
    if (soloPick.size > 1) soloPick.delete(k);
  } else soloPick.add(k);
  renderHeroes();
});
$('#solo-diff').addEventListener('click', (e) => {
  const b = e.target.closest('[data-diff]');
  if (!b) return;
  soloDiff = b.dataset.diff;
  $$('#solo-diff button').forEach((x) => x.classList.toggle('on', x === b));
});
$('#solo-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = new FormData(e.target).get('name').trim();
  if (!name) return;
  LS.set('name', name);
  const res = await request('solo:create', { heroes: [...soloPick], playerId, name: 'Solo: The Forgotten Halls', difficulty: soloDiff });
  if (!res?.ok) return ($('#lobby-error').textContent = res?.error || 'Could not start the adventure.');
  rememberTable(res.code, { gmKey: res.gmKey, name: 'Solo: The Forgotten Halls' });
  await join(res.code, name);
  const heroes = Object.values(currentScene()?.tokens || {}).filter((t) => t.kind === 'pc');
  if (heroes[0]) {
    store.selected = heroes[0].id;
    emit('selection', heroes[0].id);
    setTimeout(() => board.centerOn(heroes[0].x + 0.5, heroes[0].y + 0.5), 50);
    hint('Drag your heroes to explore. Combat starts when a monster spots you.', 8000);
  }
});

$('#join-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const code = f.get('code').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const name = f.get('name').trim();
  if (!code || !name) return;
  LS.set('name', name);
  join(code, name);
});

let joined = null;
const waiting = []; // chat messages held back until their dice land
async function join(code, name) {
  $('#lobby-error').textContent = '';
  const res = await request('table:join', { code, name, playerId, gmKey: tables[code]?.gmKey });
  store.gmKey = tables[code]?.gmKey || null;
  if (!res?.ok) {
    $('#lobby-error').textContent = res?.error || 'Could not join.';
    showLobby();
    return;
  }
  joined = { code, name };
  rememberTable(code, { name: res.state.name, lastName: name });
  history.replaceState(null, '', `#${code}`);
  store.code = code;
  store.isGM = res.isGM;
  store.playerId = res.playerId;
  document.body.classList.toggle('is-gm', store.isGM);
  ensureUi();
  loadState(res.state, true);
  enterTable();
}

// Reconnect after a dropped connection (wifi blips, laptop sleep)
socket.on('connect', () => {
  if (joined) {
    request('table:join', { code: joined.code, name: joined.name, playerId, gmKey: tables[joined.code]?.gmKey }).then((res) => {
      if (res?.ok) {
        loadState(res.state, false);
        toast('Reconnected', 'good');
      }
    });
  }
});
socket.on('disconnect', () => joined && toast('Connection lost — trying to reconnect…', 'error'));

function loadState(state, first) {
  const prevView = store.viewScene;
  store.tableName = state.name;
  store.players = state.players;
  store.scenes = state.scenes;
  store.sceneOrder = state.sceneOrder;
  store.activeScene = state.activeScene;
  store.viewScene = store.isGM && prevView && state.scenes[prevView] ? prevView : state.activeScene;
  store.chat = state.chat;
  store.initiative = state.initiative;
  if (state.ai) store.ai = state.ai;
  store.handouts = state.handouts || [];
  store.journal = state.journal || '';
  store.partyNotes = state.partyNotes || '';
  store.encounters = state.encounters || [];
  store.recap = state.recap || {};
  store.library = state.library || [];
  store.notes = state.notes || '';
  store.session = state.session || null;
  if (store.selected && !currentScene()?.tokens[store.selected]) store.selected = null;
  waiting.length = 0; // the whole chat is about to be drawn again
  emit('state', { first, sceneChanged: prevView !== store.viewScene });
}

// ---------------------------------------------------------------- table
let board;
function ensureUi() {
  if (board) return;
  board = createBoard($('#board'));
  initSidebar(board);
  initJournal();
  initAreaDialog();
  initBuildPanel(board);
  initTokenCard(board);
  initGmTools(board);
  initToolOptions(board);
}

function enterTable() {
  $('#lobby').hidden = true;
  $('#table').hidden = false;
  requestAnimationFrame(() => board.fit());
  if (!LS.get('seenControls', false)) {
    // wait for any other tip to finish, then explain the camera once
    let tries = 0;
    const tip = () => {
      if ($('#table').hidden) return;
      if ($('#hint').textContent && tries++ < 6) return setTimeout(tip, 2500);
      LS.set('seenControls', true);
      hint('Drag with the right mouse button (or any empty spot) to move the map, and scroll to zoom. Press ? for all controls.', 9000);
    };
    setTimeout(tip, 800);
  }
  renderTopbar();
  if (store.isGM && !LS.get('gm-welcomed')) {
    LS.set('gm-welcomed', true);
    setTimeout(() => {
      hint('Tip: click “Build” to make maps. Click “Invite players” to share your table.', 7000);
    }, 600);
  }
}

on('state', ({ sceneChanged }) => {
  renderTopbar();
  if (sceneChanged && board) requestAnimationFrame(() => board.fit());
});
on('scene-view', () => {
  renderTopbar();
  board?.fit();
});

function renderTopbar() {
  const name = $('#table-name');
  name.textContent = store.tableName;
  name.contentEditable = store.isGM ? 'true' : 'false';
  const s = currentScene();
  $('#scene-name').textContent = s ? s.name : '';
  $('#players').innerHTML = Object.values(store.players)
    .sort((a, b) => b.isGM - a.isGM)
    .map((p) => {
      const v = store.voice.roster.find((r) => r.playerId === p.id);
      return `<div class="avatar ${p.online ? '' : 'offline'} ${store.voice.speaking.has(p.id) ? 'speaking' : ''}" data-pid="${esc(p.id)}" style="background:${p.color}" title="${esc(p.name)}${p.isGM ? ' (GM)' : ''}${p.online ? '' : ' — away'}${v ? (v.muted ? ' · muted' : ' · on voice') : ''}">
        ${p.isGM ? '<span class="crown">👑</span>' : ''}${esc(initials(p.name))}${v ? `<span class="mic ${v.muted ? 'muted' : ''}"></span>` : ''}</div>`;
    })
    .join('');
  renderVoice();
  const banner = $('#gm-view-banner');
  const elsewhere = store.isGM && store.viewScene !== store.activeScene;
  banner.hidden = !elsewhere;
  if (elsewhere) {
    banner.innerHTML = `Prepping <b>${esc(s?.name)}</b> — players can't see this yet
      <button class="btn small primary" id="move-party">Move players here</button>
      <button class="btn small" id="back-party">Back to players</button>`;
  }
}

$('#gm-view-banner').addEventListener('click', (e) => {
  if (e.target.id === 'move-party') send('scene:activate', { id: store.viewScene });
  if (e.target.id === 'back-party') {
    store.viewScene = store.activeScene;
    store.selected = null;
    emit('scene-view');
  }
});

$('#table-name').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    e.target.blur();
  }
});
$('#table-name').addEventListener('blur', (e) => {
  if (!store.isGM) return;
  const name = e.target.textContent.trim();
  if (name && name !== store.tableName) send('table:rename', { name });
  else e.target.textContent = store.tableName;
});

$('#invite-btn').addEventListener('click', async () => {
  const link = `${location.origin}/#${store.code}`;
  modal(`<h2>Invite your players</h2>
    <p class="muted">Send them this link. They just type their name and they're in — no account needed.</p>
    <label>Invite link<input readonly value="${esc(link)}" id="invite-link" /></label>
    <p class="muted" style="margin:14px 0 6px">Or tell them the table code:</p>
    <div class="invite-code">${esc(store.code)}</div>
    <div class="actions"><button class="btn" value="cancel">Close</button><button class="btn primary" type="button" id="copy-link">Copy link</button></div>`,
  {
    onOpen(dlg) {
      dlg.querySelector('#invite-link').select();
      dlg.querySelector('#copy-link').addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(link);
          toast('Link copied', 'good');
        } catch {
          dlg.querySelector('#invite-link').select();
          document.execCommand('copy');
          toast('Link copied', 'good');
        }
      });
    },
  });
});

// ---------------------------------------------------------------- voice & sound
function renderVoice() {
  const box = $('#voice-box');
  if (!store.voice.on) {
    box.innerHTML = '<button id="voice-btn" class="btn small" title="Talk to your table with your microphone">🎙 Join voice</button>';
  } else {
    const muted = isMuted();
    box.innerHTML = `<button class="btn small ${muted ? 'danger' : 'live'}" data-v="mute" title="${muted ? 'Unmute' : 'Mute'} your microphone">${muted ? '🔇 Muted' : '🎙 Live'}</button><button class="btn small" data-v="leave" title="Leave voice">Leave</button>`;
  }
  $('#sound-btn').textContent = soundOn() ? '🔊 Sound' : '🔇 Sound';
}
$('#voice-box').addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'voice-btn') {
    b.disabled = true;
    b.textContent = 'Connecting…';
    try {
      await joinVoice();
      toast('You’re on voice. Everyone else on voice can hear you.', 'good');
    } catch (err) {
      toast(err.message, 'error');
    }
    renderVoice();
  } else if (b.dataset.v === 'mute') setMuted(!isMuted());
  else if (b.dataset.v === 'leave') leaveVoice();
});
on('voice', renderTopbar);
on('voice-speaking', () => {
  $$('#players .avatar').forEach((a) => a.classList.toggle('speaking', store.voice.speaking.has(a.dataset.pid)));
});

$('#sound-btn').addEventListener('click', () => {
  const s = currentScene();
  modal(`<h2>Sound</h2>
    <p class="muted">This scene’s ambience: <b>${esc(SOUND_LABELS[s?.ambience?.sound || 'none'])}</b>${store.isGM ? ' (change it in the GM tab, under Atmosphere)' : ''}.</p>
    <label class="row" style="gap:8px"><input type="checkbox" id="snd-on" ${soundOn() ? 'checked' : ''}/> Play ambient sound on this device</label>
    <label>Volume<input type="range" id="snd-vol" min="0" max="1" step="0.05" value="${getVolume()}"/></label>
    <div class="actions"><button class="btn primary" value="cancel">Done</button></div>`, {
    onOpen(dlg) {
      dlg.querySelector('#snd-on').addEventListener('change', (e) => {
        setSound(e.target.checked);
        LS.set('sound', e.target.checked);
        renderVoice();
      });
      dlg.querySelector('#snd-vol').addEventListener('input', (e) => {
        setVolume(Number(e.target.value));
        LS.set('volume', Number(e.target.value));
      });
    },
  });
});
setVolume(LS.get('volume', 0.5));
// browsers only allow sound after a click; turn it back on if it was on last time
document.addEventListener('pointerdown', () => {
  if (LS.get('sound', false) && !soundOn() && !$('#table').hidden) {
    setSound(true);
    renderVoice();
  }
});

$('#ask-btn').addEventListener('click', () => {
  const i = $('#chat-input');
  if (!i.value.startsWith('/ask')) i.value = `/ask ${i.value}`;
  i.focus();
  hint('Type a rules question and press Enter. Use /askall to share the answer with everyone.', 6000);
});

on('talk', (id) => {
  const s = currentScene();
  const t = s?.tokens[id];
  if (t) talkTo(s.id, t);
});

// ---------------------------------------------------------------- tools
const TOOL_HINTS = {
  select: 'Drag your tokens to move them. Drag empty space to look around. Double-click a door to open it.',
  group: 'Drag a box around tokens, or tap them one by one. Then drag any of them to move them all.',
  ruler: 'Drag to measure distance (5 ft per square).',
  ping: 'Click to ping a spot for everyone.',
  draw: 'Drag to draw on the map. Everyone sees it. Click a drawing to erase it.',
  template: 'Drag from the caster to place a spell area. Squares and creatures inside light up.',
  fog: 'Reveal or hide parts of the map: paint with the brush, drag a box, or click out a shape.',
  zone: 'Drag to mark a zone. NPCs appear, wander inside it, and talk when spoken to (double-click one).',
};
export function setTool(tool) {
  store.tool = tool;
  $$('.toolbar [data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
  emit('tool', tool);
  if (TOOL_HINTS[tool]) hint(TOOL_HINTS[tool]);
}
$$('.toolbar [data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
$('#build-toggle').addEventListener('click', () => emit('build-toggle'));
$('#grid-toggle').addEventListener('click', (e) => e.currentTarget.classList.toggle('active', !board.toggleGrid()));
$('#fit-btn').addEventListener('click', () => board.fit());
$('#zoom-in').addEventListener('click', () => board.zoom(1.25));
$('#zoom-out').addEventListener('click', () => board.zoom(0.8));
$('#controls-btn').addEventListener('click', showControls);
async function showControls() {
  const mode = LS.get('wheel', 'auto');
  const row = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
  const opt = (v, label) => `<label class="radio"><input type="radio" name="wheel" value="${v}" ${mode === v ? 'checked' : ''}/> ${label}</label>`;
  const f = await modal(`<h2>Controls</h2>
    <table class="controls-table">
      ${row('Move the map', 'Drag with the right mouse button, the middle button, or hold Space and drag. With the Select tool you can also drag any empty spot.')}
      ${row('Zoom', 'Scroll the mouse wheel. It zooms toward where your mouse is. On a touchpad, pinch.')}
      ${row('Select', 'Left-click a token. Click an empty spot to clear it.')}
      ${row('Move a token', 'Drag it with the left mouse button, or select it and use the arrow keys.')}
      ${row('Several tokens', 'Shift+click tokens, Shift+drag a box around them, or use the Group tool (M). Drag one to move them all; Shift+drag moves just that one.')}
      ${store.isGM ? row('Copy and hide', 'Ctrl+C copies what you picked and Ctrl+V pastes it where your mouse is, on any scene. Shift+H hides or shows it. Delete removes it.') : ''}
      ${row('Keys', 'Arrow keys move the map when nothing of yours is selected. + and − zoom. F fits the whole map. Esc clears your selection.')}
      ${row('Touch', 'One finger drags, two fingers move and pinch to zoom.')}
    </table>
    <div class="section-title">Scroll wheel / two-finger scroll</div>
    <div class="radios">${opt('auto', 'Automatic: a mouse wheel zooms, a touchpad moves the map')}${opt('zoom', 'Always zoom')}${opt('pan', 'Always move the map (pinch or Ctrl+scroll to zoom)')}</div>
    <div class="actions"><span style="flex:1"></span><button class="btn primary" value="ok">Done</button></div>`);
  if (!f) return;
  board.setWheelMode(f.get('wheel') || 'auto');
}

window.addEventListener('keydown', (e) => {
  if ($('#table').hidden || e.target.closest('input, textarea, select, [contenteditable=true]') || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'v') setTool('select');
  else if (k === 'm') setTool('group');
  else if (k === 'r') setTool('ruler');
  else if (k === 'p') setTool('ping');
  else if (k === 'd') setTool('draw');
  else if (k === 't') setTool('template');
  else if (k === 'h' && !e.shiftKey && store.isGM) setTool('fog');
  else if (k === 'z' && store.isGM) setTool('zone');
  else if (k === 'g') $('#grid-toggle').click();
  else if (k === 'f') board.fit();
  else if (e.key === '?') showControls();
  else if (k === 'b' && store.isGM) emit('build-toggle');
  else if (k === 'enter') {
    e.preventDefault();
    $('#chat-input').focus();
  }
});

let hintTimer;
export function hint(text, ms = 4000) {
  $('#hint').textContent = text;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => ($('#hint').textContent = ''), ms);
}
on('hint', (t) => hint(t));
on('toast', ({ text, kind }) => toast(text, kind));

// ---------------------------------------------------------------- server events
const sceneOf = (id) => store.scenes[id];

socket.on('state', (state) => loadState(state, false));
socket.on('players', (players) => {
  store.players = players;
  renderTopbar();
  emit('players');
});
socket.on('table:rename', ({ name }) => {
  store.tableName = name;
  rememberTable(store.code, { name });
  renderTopbar();
});
socket.on('toast', ({ text, kind }) => toast(text, kind));

socket.on('scene:upsert', ({ scene, sceneOrder }) => {
  store.scenes[scene.id] = scene;
  store.sceneOrder = sceneOrder;
  emit('scenes');
});
socket.on('scene:rename', ({ id, name }) => {
  if (sceneOf(id)) sceneOf(id).name = name;
  renderTopbar();
  emit('scenes');
});
socket.on('scene:delete', ({ id, sceneOrder }) => {
  delete store.scenes[id];
  store.sceneOrder = sceneOrder;
  if (store.viewScene === id) {
    store.viewScene = store.activeScene;
    emit('scene-view');
  }
  emit('scenes');
});
socket.on('scene:activate', ({ id }) => {
  store.activeScene = id;
  store.viewScene = id;
  store.selected = null;
  emit('scene-view');
  emit('scenes');
});

socket.on('map:paint', ({ sceneId, changes }) => {
  const s = sceneOf(sceneId);
  if (!s) return;
  for (const [i, layer, v] of changes) (layer === 'f' ? s.map.floor : s.map.walls)[i] = v;
  emit('map-paint');
});
socket.on('fog:config', ({ sceneId, fog }) => {
  const s = sceneOf(sceneId);
  if (!s) return;
  s.fog = fog;
  emit('fog');
});
socket.on('fog:cells', ({ sceneId, cells, value }) => {
  const s = sceneOf(sceneId);
  if (!s?.fog) return;
  const arr = s.fog.explored.split('');
  for (const i of cells) arr[i] = value;
  s.fog.explored = arr.join('');
  emit('fog');
});
socket.on('draw:add', ({ sceneId, drawing }) => {
  const s = sceneOf(sceneId);
  if (!s) return;
  (s.drawings ||= []).push(drawing);
});
socket.on('draw:remove', ({ sceneId, ids }) => {
  const s = sceneOf(sceneId);
  if (s?.drawings) s.drawings = s.drawings.filter((d) => !ids.includes(d.id));
});
socket.on('ambience', ({ sceneId, ambience }) => {
  const s = sceneOf(sceneId);
  if (!s) return;
  s.ambience = ambience;
  emit('ambience');
});
socket.on('zone:upsert', ({ sceneId, zone }) => {
  const s = sceneOf(sceneId);
  if (!s) return;
  s.zones = (s.zones || []).filter((z) => z.id !== zone.id).concat(zone);
  emit('zones');
});
socket.on('zone:remove', ({ sceneId, id }) => {
  const s = sceneOf(sceneId);
  if (!s) return;
  s.zones = (s.zones || []).filter((z) => z.id !== id);
  emit('zones');
});
socket.on('npc:say', ({ sceneId, id, text, bark, speaker }) => {
  if (sceneId === store.viewScene) board?.say(id, text, { bark, speaker });
});
socket.on('npc:typing', ({ sceneId, id }) => {
  if (sceneId === store.viewScene) board?.say(id, '…', { typing: true });
});

socket.on('map:replace', ({ sceneId, map, fog }) => {
  const s = sceneOf(sceneId);
  if (!s) return;
  const sizeChanged = s.map.w !== map.w || s.map.h !== map.h;
  s.map = map;
  if (fog) s.fog = fog;
  emit('map');
  emit('fog');
  if (sizeChanged && sceneId === store.viewScene) board?.fit();
});
socket.on('map:bg', ({ sceneId, bg, wallsHidden }) => {
  const s = sceneOf(sceneId);
  if (s) {
    s.map.bg = bg;
    if (wallsHidden) s.map.wallsHidden = true;
    else delete s.map.wallsHidden;
  }
  emit('map');
});
socket.on('prop:upsert', ({ sceneId, prop }) => {
  const s = sceneOf(sceneId);
  if (!s) return;
  const k = s.map.props.findIndex((p) => p.id === prop.id);
  if (k >= 0) s.map.props[k] = prop;
  else s.map.props.push(prop);
});
socket.on('prop:remove', ({ sceneId, ids }) => {
  const s = sceneOf(sceneId);
  if (s) s.map.props = s.map.props.filter((p) => !ids.includes(p.id));
});

socket.on('token:upsert', ({ sceneId, token }) => {
  const s = sceneOf(sceneId);
  if (!s) return;
  const isNew = !s.tokens[token.id];
  s.tokens[token.id] = token;
  if (isNew && (token.owner === store.playerId || store.isGM) && sceneId === store.viewScene && pendingSelect) {
    pendingSelect = false;
    store.selected = token.id;
    emit('selection', token.id);
  }
  emit('tokens');
});
socket.on('token:remove', ({ sceneId, id }) => {
  const s = sceneOf(sceneId);
  if (!s) return;
  delete s.tokens[id];
  board?.forgetToken(id);
  if (store.selected === id) {
    store.selected = null;
    emit('selection', null);
  }
  emit('tokens');
});
let pendingSelect = false;
on('token-added-locally', () => (pendingSelect = true));

socket.on('chat:new', (msg) => {
  store.chat.push(msg);
  if (store.chat.length > 300) store.chat.shift();
  // let the dice land before the chat gives the result away
  const rolling = msg.roll ? throwSafely(msg) : 0;
  if (!rolling && !waiting.length) return renderChatMessage(msg, true);
  const due = Math.max(performance.now() + rolling, waiting[waiting.length - 1]?.due || 0);
  waiting.push({ msg, due });
  setTimeout(showLanded, due - performance.now() + 5);
});
function throwSafely(msg) {
  try {
    return throwDice(msg);
  } catch (err) {
    console.error('dice', err); // never lose a roll over an animation
    return 0;
  }
}
function showLanded() {
  while (waiting.length && waiting[0].due <= performance.now() + 1) renderChatMessage(waiting.shift().msg, true);
}

on('remove-group', async (ids) => {
  const sceneId = store.viewScene;
  const f = await modal(`<h2>Remove ${ids.length} tokens?</h2><p class="muted">They'll all be taken off the map. This can't be undone.</p>
    <div class="actions"><button class="btn" value="cancel">Keep them</button><button class="btn danger">Remove them</button></div>`);
  if (f) for (const id of ids) send('token:remove', { sceneId, id });
});
socket.on('ping', (p) => {
  if (p.sceneId !== store.viewScene) return;
  board?.addPing(p);
});
socket.on('handouts', (list) => {
  store.handouts = list;
  emit('handouts');
});
socket.on('handout:show', (h) => showHandout(h));
socket.on('party:notes', ({ text, by }) => {
  store.partyNotes = text;
  store.partyNotesBy = by;
  emit('party-notes');
});
socket.on('library', (list) => {
  store.library = list;
  emit('library');
});
socket.on('encounters', (list) => {
  store.encounters = list;
  emit('encounters');
});
socket.on('gm:notes', ({ text }) => {
  store.notes = text;
});
socket.on('session', (session) => setSession(session));
socket.on('ai', (ai) => {
  store.ai = ai;
  emit('ai');
});
socket.on('initiative', (init) => {
  store.initiative = init;
  emit('initiative');
});

// ---------------------------------------------------------------- boot
lobbyEmbers();
const hashCode = location.hash.replace('#', '').toUpperCase();
const savedName = LS.get('name', '');
if (hashCode && savedName && tables[hashCode]) join(hashCode, savedName);
else showLobby();
socket.on('recap', (r) => {
  store.recap = { auto: !!r.auto, ai: !!r.ai };
});
