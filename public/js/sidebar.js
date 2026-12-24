// Right-hand sidebar: chat & dice, tokens, turn order, scenes.
import { store, on, emit, currentScene, canControl } from './store.js';
import { savedChars, charToken, charSummary, portraitFile } from './savedchars.js';
import { send, uploadImage } from './net.js';
import { $, $$, esc, toast, initials, timeAgo, modal } from './util.js';
import { MONSTERS } from './shared/bestiary.js';
import { request } from './net.js';
import { diceOn, setDiceOn } from './dice3d.js';

let board;

// Five tabs. Each holds one or more views; a view is a panel, or one section of the DM toolbox.
const TABS = {
  log: [['chat', 'Log']],
  combat: [['combat', 'Selected token'], ['turns', 'Turn order']],
  character: [['character', 'Character']],
  tokens: [['party', 'On the map'], ['gm:monsters', 'Monsters'], ['gm:encounter', 'Encounters']],
  notes: [['journal', 'Journal'], ['gm:notes', 'DM notes'], ['gm:handouts', 'Handouts'], ['gm:library', 'Library']],
  world: [['scenes', 'Scenes'], ['gm:mood', 'Atmosphere'], ['gm:tools', 'Generators'], ['gm:table', 'Table']],
};
const lastView = {};
let current = 'chat';
export const currentView = () => current;
const viewsOf = (tab) => TABS[tab].filter(([v]) => store.isGM || (!v.startsWith('gm:') && v !== 'scenes'));

/** Bring a side tab, or one of the views inside it, to the front. */
export function showTab(name) {
  const tab = TABS[name] ? name : Object.keys(TABS).find((k) => TABS[k].some(([v]) => v === name));
  if (!tab) return;
  const views = viewsOf(tab);
  const view = views.find(([v]) => v === (TABS[name] && name !== 'combat' ? lastView[tab] : name))?.[0] || views[0]?.[0];
  if (!view) return;
  lastView[tab] = view;
  current = view;
  $$('.tabs .tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === tab));
  if (tab === 'log') $('.tabs .tab[data-tab=log]').classList.remove('unread');
  const sub = $('#subtabs');
  sub.hidden = views.length < 2;
  sub.innerHTML = views.map(([v, l]) => `<button type="button" data-view="${v}" class="${v === view ? 'on' : ''}">${l}</button>`).join('');
  const panel = view.split(':')[0];
  $$('.tab-body').forEach((p) => (p.hidden = p.dataset.panel !== panel));
  if (panel === 'gm') emit('gm-section', view.slice(3));
  emit('side-view', view);
}

function foldPanel(folded) {
  $('#table').classList.toggle('folded', folded);
  const b = $('#panel-toggle');
  b.textContent = folded ? '‹' : '›';
  b.title = folded ? 'Bring the side panel back' : 'Fold the side panel away';
  b.setAttribute('aria-label', b.title);
}

export function initSidebar(b) {
  board = b;
  // tabs
  $$('.tabs .tab').forEach((t) => t.addEventListener('click', () => (t.dataset.tab === 'combat' && lastView.combat ? showTab(lastView.combat) : showTab(t.dataset.tab))));
  $('#subtabs').addEventListener('click', (e) => {
    const v = e.target.closest('[data-view]')?.dataset.view;
    if (v) showTab(v);
  });
  $('#panel-toggle').addEventListener('click', () => foldPanel(!$('#table').classList.contains('folded')));
  initDice();
  on('state', () => {
    showTab(current);
    renderChat();
    renderParty();
    renderTurns();
    renderScenes();
  });
  on('tokens', () => {
    renderParty();
    renderTurns();
  });
  on('players', renderParty);
  on('selection', renderPartySelection);
  on('initiative', renderTurns);
  on('ai', renderTurns);
  on('scenes', () => {
    renderScenes();
    renderParty();
  });
  on('scene-view', () => {
    renderScenes();
    renderParty();
  });
}

// ---------------------------------------------------------------- chat & dice
const DICE = [4, 6, 8, 10, 12, 20, 100];
const DIE_SHAPES = {
  4: 'M12 3l9 16H3z',
  6: 'M5 5h14v14H5z',
  8: 'M12 2l9 10-9 10-9-10z',
  10: 'M12 2l9 8-3 10H6L3 10z',
  12: 'M12 2l9 6v8l-9 6-9-6V8z',
  20: 'M12 2l9 5v10l-9 5-9-5V7zM12 2v6M3 7l9 1 9-1M12 8l-5 9h10z',
  100: 'M8 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12M16 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12',
};
let adv = '';

function initDice() {
  $('#dice-buttons').innerHTML = DICE.map(
    (d) => `<button class="die" data-die="${d}" title="Roll a d${d}"><svg viewBox="0 0 24 24"><path d="${DIE_SHAPES[d]}"/></svg>d${d}</button>`,
  ).join('');
  $('#dice-buttons').addEventListener('click', (e) => {
    const d = e.target.closest('[data-die]')?.dataset.die;
    if (!d) return;
    const mod = Number($('#dice-mod').value) || 0;
    const modStr = mod ? (mod > 0 ? `+${mod}` : `${mod}`) : '';
    let expr = `1d${d}${modStr}`;
    if (d === '20' && adv) expr = `2d20${adv === 'adv' ? 'kh1' : 'kl1'}${modStr}`;
    send('roll', { expr, secret: $('#dice-secret').checked, label: d === '20' && adv ? (adv === 'adv' ? 'Advantage' : 'Disadvantage') : '' });
  });
  $('#dice-3d').checked = diceOn();
  $('#dice-3d').addEventListener('change', (e) => setDiceOn(e.target.checked));
  $('#adv-seg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-adv]');
    if (!b) return;
    adv = b.dataset.adv;
    $$('#adv-seg button').forEach((x) => x.classList.toggle('on', x === b));
  });
  $('#chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#chat-input');
    const text = input.value.trim();
    if (!text) return;
    const m = text.match(/^\/(r|roll|gr|gmroll)\s+(.+)$/i);
    if (m) {
      const [expr, ...label] = m[2].split(/\s+#\s*|\s+for\s+/i);
      send('roll', { expr, label: label.join(' '), secret: /^g/i.test(m[1]) });
    } else if (/^\/(help|\?)$/i.test(text)) {
      renderChatMessage({ from: 'system', name: 'Table', ts: Date.now(), text: 'Rolls: /r 1d20+5 · /r 2d20kh1 (advantage) · /r 4d6dl1 (drop lowest) · /gr 1d20 (secret to GM) · add "for Attack" to label it. Rules: /ask how does grappling work? (only you see the answer) · /askall … (everyone sees it). Whisper: /w Name message.' }, true);
    } else if (/^\/ask(all)?\s+/i.test(text)) {
      const share = /^\/askall/i.test(text);
      const question = text.replace(/^\/ask(all)?\s+/i, '');
      request('rules:ask', { question, share }).then((res) => {
        if (res?.error) toast(res.error, 'error');
        else showThinking();
      });
    } else if (/^\/(w|whisper)\s+/i.test(text)) {
      const rest = text.replace(/^\/(w|whisper)\s+/i, '');
      // match the longest player name at the start
      const target = Object.values(store.players).filter((p) => p.id !== store.playerId)
        .sort((a, b) => b.name.length - a.name.length)
        .find((p) => rest.toLowerCase().startsWith(p.name.toLowerCase()));
      if (!target) {
        toast('Whisper to whom? Type /w then their name, then your message.', 'error');
        return;
      }
      const msg = rest.slice(target.name.length).trim();
      if (msg) send('chat', { text: msg, to: target.id });
    } else {
      send('chat', { text });
    }
    input.value = '';
  });
}

function renderChat() {
  $('#chat-log').innerHTML = '';
  for (const m of store.chat) renderChatMessage(m, false);
  if (!store.chat.length) {
    renderChatMessage({ from: 'system', name: 'Table', ts: Date.now(), text: 'Welcome! Click a die below to roll, or type /help for roll commands.' }, false);
  }
}

function showThinking() {
  const log = $('#chat-log');
  log.querySelector('.msg.thinking')?.remove();
  const div = document.createElement('div');
  div.className = 'msg sage thinking';
  div.innerHTML = '<span class="who">📖 Rules Sage</span><div class="dots"><i></i><i></i><i></i></div>';
  log.append(div);
  log.scrollTop = log.scrollHeight;
  setTimeout(() => div.remove(), 30000);
}

const rich = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)\*([^*\n]+)\*(?=\s|$|[.,!?])/g, '$1<i>$2</i>').replace(/\n/g, '<br>');

export function renderChatMessage(m, fresh) {
  const log = $('#chat-log');
  if (m.from === 'sage') log.querySelector('.msg.thinking')?.remove();
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  const div = document.createElement('div');
  if (m.from === 'system') {
    div.className = 'msg system';
    div.textContent = m.text;
  } else if (m.from === 'narrator') {
    div.className = `msg narrator ${m.big ? 'big' : ''}`;
    div.innerHTML = m.name && m.name !== 'Narrator' ? `<span class="who" style="color:${m.color || 'var(--ember-2)'}">${esc(m.name)}</span> ${esc(m.text)}` : esc(m.text);
    if (m.handout) {
      const b = document.createElement('button');
      b.className = 'btn small';
      b.style.marginLeft = '8px';
      b.textContent = 'Open';
      b.addEventListener('click', () => {
        const h = store.handouts.find((x) => x.id === m.handout);
        if (h) import('./gmtools.js').then((g) => g.showHandout(h));
      });
      div.append(b);
    }
  } else if (m.from === 'sage') {
    div.className = 'msg sage';
    div.innerHTML = `<span class="who">📖 Rules Sage</span>${m.to ? '<span class="secret-tag">only you</span>' : ''}<span class="time">${timeAgo(m.ts)}</span>
      <div class="q">${esc(m.askedBy)} asked: “${esc(m.question)}”</div><div class="a">${rich(m.text)}</div>${m.source === 'notes' ? '<div class="src">From the built-in rules notes</div>' : ''}`;
  } else if (m.from === 'npc') {
    div.className = 'msg npc';
    div.innerHTML = `<span class="who" style="color:${m.color || 'var(--ember-2)'}">💬 ${esc(m.name)}</span><span class="time">${timeAgo(m.ts)}</span><div>${rich(m.text)}</div>`;
  } else {
    div.className = `msg ${m.to ? 'whisper' : ''}`;
    const tag = m.to ? `<span class="secret-tag">${m.from === store.playerId ? `whisper to ${esc(m.toName)}` : 'whispers to you'}</span>` : m.toNpc ? `<span class="secret-tag npc-tag">to ${esc(m.toNpc)}</span>` : '';
    const head = `<span class="who" style="color:${m.color || 'var(--text)'}">${esc(m.name)}</span><span class="time">${timeAgo(m.ts)}</span>${m.gmOnly ? '<span class="secret-tag">secret</span>' : ''}${tag}`;
    if (m.roll && 'hit' in m) div.innerHTML = head + attackHtml(m);
    else if (m.roll) div.innerHTML = head + rollHtml(m.roll, m.label);
    else div.innerHTML = `${head}<div>${esc(m.text)}</div>`;
  }
  log.append(div);
  if (atBottom || fresh) log.scrollTop = log.scrollHeight;
  if (fresh && current !== 'chat') $('.tabs .tab[data-tab=log]').classList.add('unread');
  if (fresh && m.roll?.crit) {
    const f = document.createElement('div');
    f.className = `crit-flash ${m.roll.crit === 'fail' ? 'fail' : ''}`;
    document.body.append(f);
    setTimeout(() => f.remove(), 1000);
  }
}

function attackHtml(m) {
  const r = m.roll;
  const kept = r.detail[0].rolls.filter((x) => x.kept)[0]?.value;
  const dice = r.detail[0].rolls.map((x) => (x.kept ? `<b>${x.value}</b>` : `<s>${x.value}</s>`)).join(' ');
  const cls = kept === 20 ? 'crit-success' : kept === 1 ? 'crit-fail' : '';
  return `<div class="roll attack-roll ${cls}">
    <span class="label"><b>${esc(m.label)}</b></span>
    <span class="breakdown">🎲 ${dice} ${r.total - (kept ?? 0) >= 0 ? '+' : '−'} ${Math.abs(r.total - (kept ?? 0))} = ${r.total} → ${m.hit ? (kept === 20 ? '<span class="max">CRIT!</span>' : '<span class="max">hit</span>') : '<span class="min">miss</span>'}</span>
    <span class="total ${m.hit ? '' : 'miss'}">${m.hit ? m.dmg?.total ?? '' : '✕'}</span>
    ${m.hit && m.dmg ? `<span class="expr">damage ${esc(m.dmg.expression)}</span>` : ''}</div>`;
}

function rollHtml(r, label) {
  const parts = r.detail.map((d, k) => {
    const sign = d.sign < 0 ? ' − ' : k ? ' + ' : '';
    if (d.kind === 'flat') return sign + d.value;
    const dice = d.rolls
      .map((x) => {
        const cls = x.value === d.sides ? 'max' : x.value === 1 ? 'min' : '';
        const v = `<span class="${cls}">${x.value}</span>`;
        return x.kept ? v : `<s>${x.value}</s>`;
      })
      .join(', ');
    return `${sign}[${dice}]`;
  });
  const crit = r.crit === 'success' ? '<span class="crit-tag" style="color:var(--ember-2)">Natural 20!</span>' : r.crit === 'fail' ? '<span class="crit-tag" style="color:#ff8a7a">Natural 1</span>' : '';
  return `<div class="roll ${r.crit ? `crit-${r.crit}` : ''}">
    <span class="label">${label ? `<b>${esc(label)}</b> · ` : ''}<span class="expr">${esc(r.expression)}</span></span>
    <span class="breakdown">${parts.join('')}</span>${crit}
    <span class="total">${r.total}</span></div>`;
}

// ---------------------------------------------------------------- tokens
const COLORS = ['#c0392b', '#d35400', '#d4a017', '#27ae60', '#16a085', '#2980b9', '#8e44ad', '#7f8c8d', '#2c3e50', '#e07ac2'];
export { MONSTERS };

function tokenDot(t) {
  return t.img
    ? `<span class="dot" style="background-image:url('${esc(t.img)}');background-color:${t.color}"></span>`
    : `<span class="dot" style="background:${t.color}">${esc(initials(t.name))}</span>`;
}

function renderParty() {
  const panel = $('[data-panel=party]');
  const s = currentScene();
  if (!s) return;
  const tokens = Object.values(s.tokens);
  const mine = tokens.filter((t) => t.owner === store.playerId);
  const pcs = tokens.filter((t) => t.kind === 'pc' && t.owner !== store.playerId);
  const others = tokens.filter((t) => t.kind !== 'pc' && t.owner !== store.playerId);
  const item = (t) => `<div class="list-item ${store.selected === t.id ? 'sel' : ''}" data-token="${t.id}">
      ${tokenDot(t)}
      <div class="grow"><div class="title">${esc(t.name)}${t.hidden ? ' <span class="muted">(hidden)</span>' : ''}</div>
      <div class="sub">${canControl(t) ? `HP ${t.hp}/${t.maxHp} · AC ${t.ac}` : esc(store.players[t.owner]?.name || (t.kind === 'pc' ? 'Player character' : t.kind === 'npc' ? 'NPC · double-click to talk' : 'Creature'))}</div></div></div>`;
  const section = (title, list) => (list.length ? `<div class="section-title">${title}</div><div class="list">${list.map(item).join('')}</div>` : '');
  const saved = savedChars();
  panel.innerHTML = `
    <div class="row"><button class="btn primary" id="build-char-btn" style="flex:1">Create a character</button><button class="btn" id="add-token-btn" title="${store.isGM ? 'A token with your own stats' : 'Skip the builder and type your own stats'}">＋ ${store.isGM ? 'Token' : 'Quick add'}</button></div>
    ${saved.length ? `<div class="section-title">Your saved characters <span class="muted" style="text-transform:none;letter-spacing:0">click to add to the map</span></div>
      <div class="saved-chars">${saved.map((c) => `<button class="btn small" data-saved="${esc(c.savedId)}" title="${esc(charSummary(c))}">${esc(c.name || 'Unnamed')}</button>`).join('')}</div>` : ''}
    ${section(store.isGM ? 'Your tokens' : 'Your characters', mine)}
    ${section('Party', pcs)}
    ${section(store.isGM ? 'Creatures & NPCs' : 'Others on the map', others)}
    ${tokens.length ? '' : '<div class="empty">No tokens yet. Add one to get started!</div>'}`;
  panel.querySelector('#add-token-btn').addEventListener('click', () => tokenForm());
  panel.querySelector('#build-char-btn').addEventListener('click', newCharacter);
  panel.querySelectorAll('[data-saved]').forEach((b) =>
    b.addEventListener('click', () => {
      const c = savedChars().find((x) => x.savedId === b.dataset.saved);
      if (c) bringIn(c);
    }),
  );
  panel.querySelectorAll('[data-token]').forEach((el) =>
    el.addEventListener('click', () => {
      const t = s.tokens[el.dataset.token];
      store.selected = t.id;
      emit('selection', t.id);
      board.centerOn(t.x + (t.size || 1) / 2, t.y + (t.size || 1) / 2);
    }),
  );
}

export const newCharacter = () => window.open(`/characters?table=${encodeURIComponent(store.code)}&seat=${seat}#new`, '_blank');

function renderPartySelection() {
  $$('[data-panel=party] [data-token]').forEach((el) => el.classList.toggle('sel', el.dataset.token === store.selected || store.group.has(el.dataset.token)));
}

// a character finished on the Characters page (opened from this very tab) walks straight onto the map
const seat = Math.random().toString(36).slice(2, 10);
window.addEventListener('storage', (e) => {
  if (e.key === 'emberhold:characters' && store.code) renderParty();
  if (e.key !== 'emberhold:bring' || !e.newValue) return;
  const b = JSON.parse(e.newValue);
  const c = b.code === store.code && b.seat === seat && savedChars().find((x) => x.savedId === b.savedId);
  if (!c) return;
  bringIn(c);
});

// put a saved character on the map, picture and all
async function bringIn(c) {
  let img = null;
  try {
    const file = await portraitFile(c);
    if (file) img = await uploadImage(file, store.code);
  } catch {
    toast('Their picture didn’t upload, so they’re here without it.', 'error');
  }
  placeToken({ ...charToken(c), img });
  toast(`${c.name} has joined the map.`, 'good');
}

let recentPlacements = [];
export function placeToken(data) {
  const s = currentScene();
  const c = board.viewCenter();
  const size = data.size || 1;
  // find a free nearby square
  let x = Math.round(c.x - size / 2);
  let y = Math.round(c.y - size / 2);
  const now = Date.now();
  recentPlacements = recentPlacements.filter((p) => now - p.t < 3000 && p.sceneId === s.id);
  const others = [...Object.values(s.tokens), ...recentPlacements];
  const taken = (px, py) => others.some((t) => Math.abs(t.x - px) < Math.max(size, t.size || 1) && Math.abs(t.y - py) < Math.max(size, t.size || 1));
  for (let r = 0; r < 6 && taken(x, y); r++) {
    const spots = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) spots.push([x + dx, y + dy]);
    const free = spots.find(([px, py]) => !taken(px, py));
    if (free) [x, y] = free;
  }
  x = Math.max(0, Math.min(s.map.w - size, x));
  y = Math.max(0, Math.min(s.map.h - size, y));
  recentPlacements.push({ x, y, size, t: now, sceneId: s.id });
  emit('token-added-locally');
  send('token:add', { sceneId: s.id, token: { ...data, x, y } });
}

export async function tokenForm(existing) {
  const t = existing || { name: '', color: COLORS[Math.floor(Math.random() * COLORS.length)], hp: 10, maxHp: 10, ac: 10, initMod: 0, size: 1, kind: store.isGM ? 'npc' : 'pc' };
  let img = t.img || null;
  let color = t.color;
  const playersOpts = Object.values(store.players).filter((p) => !p.isGM)
    .map((p) => `<option value="${p.id}" ${t.owner === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  const f = await modal(`
    <h2>${existing ? 'Edit token' : store.isGM ? 'Add a token' : 'Add your character'}</h2>
    <div style="display:grid;gap:10px;margin-top:10px">
      <label>Name<input name="name" value="${esc(t.name)}" maxlength="40" required placeholder="${store.isGM ? 'Goblin boss' : 'Thalia the Brave'}" /></label>
      <div class="grid3">
        <label>Max HP<input name="maxHp" type="number" value="${t.maxHp}" min="0" max="9999" /></label>
        <label>Armor Class<input name="ac" type="number" value="${t.ac}" min="0" max="50" /></label>
        <label>Initiative bonus<input name="initMod" type="number" value="${t.initMod}" min="-10" max="20" /></label>
      </div>
      <div class="grid2">
        <label>Size<select name="size">
          ${[[0.5, 'Tiny'], [1, 'Small / Medium'], [2, 'Large'], [3, 'Huge'], [4, 'Gargantuan']].map(([v, n]) => `<option value="${v}" ${Number(t.size) === v ? 'selected' : ''}>${n}</option>`).join('')}
        </select></label>
        ${store.isGM ? `<label>Type<select name="kind">
          ${[['pc', 'Player character'], ['npc', 'NPC'], ['monster', 'Monster']].map(([v, n]) => `<option value="${v}" ${t.kind === v ? 'selected' : ''}>${n}</option>`).join('')}
        </select></label>` : '<span></span>'}
      </div>
      <div class="grid2">
        <label>Speed (ft)<input name="speed" type="number" value="${t.speed ?? 30}" min="0" max="120" step="5" /></label>
        <label title="How far this token sees in the dark (darkvision or a carried torch). Used by fog of war.">Sees in the dark (ft)<input name="sight" type="number" value="${t.sight ?? 60}" min="0" max="300" step="5" /></label>
      </div>
      <label>Attacks <span class="muted" style="font-weight:400">name · to-hit bonus · damage · reach/range in ft</span>
        <div style="display:grid;gap:6px" id="atk-rows">${[0, 1, 2].map((k) => {
          const a = (t.attacks || [])[k] || {};
          return `<div class="row" style="gap:6px"><input name="an${k}" placeholder="${k ? '' : 'Longsword'}" value="${esc(a.name || '')}" style="flex:2" />
            <input name="ab${k}" type="number" placeholder="+5" value="${a.bonus ?? ''}" style="flex:0 0 58px" />
            <input name="ad${k}" placeholder="1d8+3" value="${esc(a.damage || '')}" style="flex:1" />
            <input name="ar${k}" type="number" placeholder="5" step="5" value="${a.range ? a.range * 5 : ''}" style="flex:0 0 62px" /></div>`;
        }).join('')}</div></label>
      ${store.isGM ? `<label>Controlled by<select name="owner"><option value="">Just me (GM)</option>${playersOpts}</select></label>` : ''}
      <label>Color<div class="color-row" id="color-row">${COLORS.map((c) => `<button type="button" class="color-dot ${c === color ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}</div></label>
      <label>Picture (optional)<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" id="tok-img" /></label>
      ${img ? `<label class="check"><input type="checkbox" name="clearImg" /> Remove current picture</label>` : ''}
    </div>
    <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary" value="ok">${existing ? 'Save' : 'Add to map'}</button></div>`,
  {
    onOpen(dlg) {
      dlg.querySelector('#color-row').addEventListener('click', (e) => {
        const c = e.target.dataset.c;
        if (!c) return;
        color = c;
        dlg.querySelectorAll('.color-dot').forEach((d) => d.classList.toggle('on', d.dataset.c === c));
      });
      dlg.querySelector('[name=name]').focus();
    },
  });
  if (!f) return;
  const file = $('#tok-img')?.files?.[0];
  if (file) {
    try {
      img = await uploadImage(file, store.code);
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  if (f.get('clearImg')) img = null;
  const maxHp = Number(f.get('maxHp')) || 0;
  const data = {
    name: f.get('name'), maxHp, ac: Number(f.get('ac')) || 0, initMod: Number(f.get('initMod')) || 0,
    size: Number(f.get('size')) || 1, color, img,
    speed: Number(f.get('speed')) || 30,
    sight: Number(f.get('sight')) || 0,
    attacks: [0, 1, 2].map((k) => {
      const name = (f.get(`an${k}`) || '').trim();
      const damage = (f.get(`ad${k}`) || '').trim().split(' ').join('');
      if (!name || !damage) return null;
      const prev = (t.attacks || [])[k] || {};
      return { ...prev, name, damage, bonus: Number(f.get(`ab${k}`)) || 0, range: Math.max(1, Math.round((Number(f.get(`ar${k}`)) || 5) / 5)) };
    }).filter(Boolean),
  };
  if (store.isGM) {
    data.kind = f.get('kind');
    data.owner = f.get('owner') || null;
  }
  if (existing) {
    if (existing.maxHp !== maxHp && existing.hp === existing.maxHp) data.hp = maxHp;
    send('token:update', { sceneId: currentScene().id, id: existing.id, patch: data });
  } else {
    placeToken({ ...data, hp: maxHp });
  }
}

// ---------------------------------------------------------------- turns
function renderTurns() {
  const panel = $('[data-panel=turns]');
  const init = store.initiative;
  const s = store.scenes[store.activeScene];
  const entries = init.entries;
  const tokenOf = (e) => s?.tokens[e.tokenId];
  panel.innerHTML = `
    <div class="panel-box">
      <div class="row" style="justify-content:space-between">
        <b>${init.active ? `Round ${init.round}` : 'Turn order'}</b>
        ${store.isGM ? (init.active
          ? '<span class="row" style="flex:none"><button class="btn small" id="prev-turn">◀</button><button class="btn small primary" id="next-turn">Next turn ▶</button></span>'
          : `<button class="btn small primary" id="start-combat" ${entries.length ? '' : 'disabled'}>Start combat</button>`) : ''}
      </div>
      <div class="list">${entries.length ? entries.map((e, k) => {
        const t = tokenOf(e);
        return `<div class="init-row ${init.active && k === init.turn ? 'current' : ''}">
          ${t ? tokenDot(t) : '<span class="dot" style="background:#444">?</span>'}
          <span class="name">${esc(e.name)}</span>
          ${store.isGM ? `<input class="val" type="number" data-k="${k}" value="${e.value}" /><button class="btn small ghost" data-del="${k}" title="Remove">✕</button>` : `<b>${e.value ?? '?'}</b>`}
        </div>`;
      }).join('') : '<div class="empty">Nobody has rolled initiative yet.</div>'}</div>
      ${store.isGM && init.active ? '<button class="btn small danger" id="end-combat">End combat</button>' : ''}
    </div>
    ${myTurn() ? '<button class="btn primary" id="end-turn">✓ End my turn</button>' : ''}
    ${store.isGM ? `<div class="panel-box">
      <label class="check"><input type="checkbox" id="ai-enemies" ${store.ai.enemies ? 'checked' : ''}/> <b>AI controls the monsters</b></label>
      <p class="muted" style="margin:0;font-size:12.5px">On their turn, monsters move around walls, pick targets and attack on their own. ${store.ai.claude ? 'Claude is choosing their tactics and giving them a voice.' : 'Using the built-in tactics engine.'}</p>
    </div>
    <div class="section-title">Encounter simulator</div>
    <div class="panel-box">
      <p class="muted" style="margin:0;font-size:12.5px">Is this fight too easy or deadly? Play it out hundreds of times with the AI running both sides, using the tokens on this map.</p>
      <div class="row"><button class="btn" id="sim-run">📊 Test this fight</button><button class="btn" id="sim-watch">▶ Watch it play out</button></div>
      <div id="sim-result"></div>
    </div>` : ''}
    <div class="section-title">Roll initiative</div>
    <div class="list">
      ${store.isGM ? `<button class="btn" id="init-monsters">Roll for all creatures</button>` : ''}
      <button class="btn" id="init-mine">Roll for my ${store.isGM ? 'tokens' : 'character(s)'}</button>
      <button class="btn" id="init-selected">Roll for selected token</button>
    </div>
    <p class="muted" style="font-size:12.5px;margin:0">Rolls 1d20 + the token's initiative bonus and sorts the order for you.</p>`;
  const tokens = s ? Object.values(s.tokens) : [];
  const rollFor = (list) => {
    if (!list.length) return toast('No matching tokens on the map', 'error');
    send('initiative:roll', { tokenIds: list.map((t) => t.id) });
  };
  panel.querySelector('#init-mine')?.addEventListener('click', () => rollFor(tokens.filter((t) => t.owner === store.playerId)));
  panel.querySelector('#init-monsters')?.addEventListener('click', () => rollFor(tokens.filter((t) => t.kind !== 'pc')));
  panel.querySelector('#init-selected')?.addEventListener('click', () => rollFor(tokens.filter((t) => t.id === store.selected && canControl(t))));
  const set = (patch) => send('initiative:set', { initiative: { ...init, ...patch } });
  panel.querySelector('#start-combat')?.addEventListener('click', () => {
    set({ active: true, turn: 0, round: 1 });
    send('chat', { text: '⚔️ Roll for initiative! Combat begins.' });
  });
  panel.querySelector('#end-turn')?.addEventListener('click', () => send('initiative:end-turn'));
  panel.querySelector('#ai-enemies')?.addEventListener('change', (e) => send('ai:set', { enemies: e.target.checked }));
  panel.querySelector('#sim-run')?.addEventListener('click', runSimulation);
  panel.querySelector('#sim-watch')?.addEventListener('click', () => send('sim:watch'));
  if (lastSim) showSim(lastSim);
  panel.querySelector('#end-combat')?.addEventListener('click', () => set({ active: false, turn: 0, round: 1, entries: [] }));
  panel.querySelector('#next-turn')?.addEventListener('click', () => nextTurn(1));
  panel.querySelector('#prev-turn')?.addEventListener('click', () => nextTurn(-1));
  panel.querySelectorAll('.val').forEach((inp) =>
    inp.addEventListener('change', () => {
      const list = entries.map((e) => ({ ...e }));
      list[inp.dataset.k].value = Number(inp.value) || 0;
      list.sort((a, b) => b.value - a.value);
      set({ entries: list });
    }),
  );
  panel.querySelectorAll('[data-del]').forEach((b) =>
    b.addEventListener('click', () => {
      const list = entries.filter((_, k) => k !== Number(b.dataset.del));
      set({ entries: list, turn: Math.min(init.turn, Math.max(0, list.length - 1)) });
    }),
  );
  renderInitStrip();
}

export function myTurn() {
  const init = store.initiative;
  if (!init.active) return false;
  const e = init.entries[init.turn];
  const t = store.scenes[store.activeScene]?.tokens[e?.tokenId];
  return !!t && t.owner === store.playerId;
}

let lastSim = null;
async function runSimulation() {
  const box = $('#sim-result');
  box.innerHTML = '<div class="muted">Running battles…</div>';
  const res = await request('sim:run', { runs: 300 });
  lastSim = res;
  showSim(res);
}

function showSim(res) {
  const box = $('#sim-result');
  if (!box) return;
  if (res.error) {
    box.innerHTML = `<div class="sim-card"><span class="muted">${esc(res.error)}</span></div>`;
    return;
  }
  const pct = (v) => `${Math.round(v * 100)}%`;
  const colors = { Easy: '#5fc77a', Medium: '#e0b84a', Hard: '#e8873d', Deadly: '#e05a4a' };
  box.innerHTML = `<div class="sim-card">
    <div class="sim-verdict" style="color:${colors[res.verdict]}">${res.verdict}</div>
    <div class="sim-line"><b>${pct(res.winRate)}</b> of fights won by the party</div>
    <div class="sim-line">Based on <b>${res.runs}</b> simulated fights. Lasts about <b>${res.avgRounds.toFixed(1)}</b> rounds · party ends with <b>${pct(res.partyHpLeft)}</b> of its HP</div>
    ${res.downs.map((d) => `<div class="sim-bar"><span>${esc(d.name)} goes down</span><i style="--w:${pct(d.rate)}"></i><b>${pct(d.rate)}</b></div>`).join('')}
  </div>`;
}

export function nextTurn(dir) {
  const init = store.initiative;
  if (!init.entries.length) return;
  let turn = init.turn + dir;
  let round = init.round;
  if (turn >= init.entries.length) {
    turn = 0;
    round++;
  } else if (turn < 0) {
    turn = init.entries.length - 1;
    round = Math.max(1, round - 1);
  }
  send('initiative:set', { initiative: { ...init, turn, round } });
}

function renderInitStrip() {
  const strip = $('#init-strip');
  const init = store.initiative;
  strip.hidden = !init.active || !init.entries.length;
  if (strip.hidden) return;
  const s = store.scenes[store.activeScene];
  strip.innerHTML = `<span class="round">Round ${init.round}</span>${init.entries.map((e, k) => {
    const t = s?.tokens[e.tokenId];
    return `<span class="init-chip ${k === init.turn ? 'current' : ''}"><span class="dot" style="background:${t?.color || '#555'}">${esc(initials(e.name))}</span>${esc(e.name)}</span>`;
  }).join('')}${myTurn() ? '<button class="btn small primary" id="strip-end">End my turn ✓</button>' : store.isGM ? '<button class="btn small primary" id="strip-next">Next ▶</button>' : ''}`;
  strip.querySelector('#strip-next')?.addEventListener('click', () => nextTurn(1));
  strip.querySelector('#strip-end')?.addEventListener('click', () => send('initiative:end-turn'));
  strip.querySelector('.current')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

// ---------------------------------------------------------------- scenes
function renderScenes() {
  if (!store.isGM) return;
  const panel = $('[data-panel=scenes]');
  panel.innerHTML = `
    <p class="muted" style="margin:0;font-size:12.5px">Scenes are your maps. Prep the next one while players explore this one, then move everyone over when you're ready.</p>
    <div class="list">${store.sceneOrder.map((id) => {
      const sc = store.scenes[id];
      if (!sc) return '';
      return `<div class="list-item scene-item" data-scene="${id}">
        <div class="grow"><div class="title">${esc(sc.name)}</div><div class="sub">${sc.map.w} × ${sc.map.h} squares · ${Object.keys(sc.tokens).length} tokens</div></div>
        ${id === store.activeScene ? '<span class="badge">Players here</span>' : ''}
        ${id === store.viewScene && id !== store.activeScene ? '<span class="badge view">Viewing</span>' : ''}
      </div>
      <div class="row" style="margin:-2px 0 6px">
        ${id !== store.viewScene ? `<button class="btn small" data-view="${id}">Open</button>` : ''}
        ${id !== store.activeScene ? `<button class="btn small primary" data-activate="${id}">Move players here</button>` : ''}
        <button class="btn small" data-rename="${id}">Rename</button>
        ${id !== store.activeScene ? `<button class="btn small danger" data-delete="${id}">Delete</button>` : ''}
      </div>`;
    }).join('')}</div>
    <div class="section-title">New scene</div>
    <div class="gen-grid">
      <button class="gen" data-new=""><span class="ico">⬜</span><b>Blank</b><small>An empty page to build on, or import a map into it</small></button>
    </div>`;
  panel.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.view) {
      store.viewScene = b.dataset.view;
      store.selected = null;
      emit('scene-view');
    } else if (b.dataset.activate) send('scene:activate', { id: b.dataset.activate });
    else if (b.dataset.rename) {
      const f = await modal(`<h2>Rename scene</h2><label>Name<input name="name" value="${esc(store.scenes[b.dataset.rename].name)}" maxlength="40" /></label>
        <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary">Save</button></div>`);
      if (f) send('scene:rename', { id: b.dataset.rename, name: f.get('name') });
    } else if (b.dataset.delete) {
      const f = await modal(`<h2>Delete “${esc(store.scenes[b.dataset.delete].name)}”?</h2><p class="muted">This removes the map and its tokens. It can't be undone.</p>
        <div class="actions"><button class="btn" value="cancel">Keep it</button><button class="btn danger">Delete</button></div>`);
      if (f) send('scene:delete', { id: b.dataset.delete });
    } else if ('new' in b.dataset) {
      const name = `Scene ${store.sceneOrder.length + 1}`;
      const size = [32, 22];
      const { request } = await import('./net.js');
      const res = await request('scene:create', { name, w: size[0], h: size[1] });
      if (res?.id) {
        store.viewScene = res.id;
        store.selected = null;
        emit('scene-view');
        toast('New scene ready. Players will see it when you move them here.', 'good');
      }
    }
  };
}
