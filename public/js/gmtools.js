// Game Master toolbox: generators, encounter builder, monster lookup, notes, handouts, table tools.
import { store, on, emit, currentScene } from './store.js';
import { send, request, uploadImage } from './net.js';
import { $, $$, esc, toast, modal } from './util.js';
import { npc, names, loot, rumor, hook, rateEncounter, CR_XP, crLabel, CONDITIONS_HELP } from './shared/tables.js';
import { MONSTERS, SIZE_LABEL, CR_BANDS, typeOf, filterMonsters } from './shared/bestiary.js';
import { placeToken } from './sidebar.js';
import { SOUND_LABELS, WEATHER_LABELS } from './ambience.js';
import { ZONE_THEMES } from './shared/zones.js';
import { setTool } from './main.js';
import { libraryHtml, bindLibrary, libraryMonsters } from './library.js';

const findMonster = (name) => MONSTERS.find((m) => m.name === name) || libraryMonsters().find((m) => m.name === name);

const SECTIONS = [
  ['mood', '🌧 Atmosphere'],
  ['tools', '🎲 Generators'],
  ['encounter', '⚔️ Encounter'],
  ['monsters', '📖 Monsters'],
  ['notes', '📝 Notes'],
  ['handouts', '📜 Handouts'],
  ['library', '📚 Library'],
  ['table', '🛠 Table'],
];
let section = 'mood';
let board;
let results = []; // generator output cards
let nameKind = 'people';
let lootTier = 'low';
let encounter = []; // [{name, count}]
let partyLevel = 3;
let partySizeOverride = null;
let lastTest = null;
let monsterQuery = '';
let monsterFilter = { type: '', size: '', cr: '', source: '' };
let openMonster = null;
let notesTimer;

export function initGmTools(b) {
  board = b;
  on('state', () => {
    renderHandoutButton();
    renderTimer();
    if (store.isGM) render();
  });
  on('handouts', () => {
    renderHandoutButton();
    if (store.isGM && section === 'handouts') render();
  });
  on('tokens', () => store.isGM && section === 'encounter' && renderPartyLine());
  on('encounters', () => store.isGM && section === 'encounter' && render());
  on('library', () => store.isGM && ['library', 'encounter', 'monsters'].includes(section) && render());
  on('session', renderTimer);
  for (const evt of ['fog', 'ambience', 'zones', 'scene-view']) on(evt, () => store.isGM && section === 'mood' && render());
  setInterval(renderTimer, 20_000);
  $('#handouts-btn').addEventListener('click', showHandoutList);
}

// ---------------------------------------------------------------- shell
function render() {
  const panel = $('[data-panel=gm]');
  if (!panel) return;
  const scroll = panel.scrollTop;
  panel.innerHTML = `<div class="gm-nav">${SECTIONS.map(([k, label]) => `<button class="chip ${k === section ? 'on' : ''}" data-sec="${k}">${label}</button>`).join('')}</div>
    <div class="gm-body">${({ mood: moodHtml, tools: toolsHtml, encounter: encounterHtml, monsters: monstersHtml, notes: notesHtml, handouts: handoutsHtml, library: libraryHtml, table: tableHtml })[section]()}</div>`;
  panel.querySelectorAll('[data-sec]').forEach((b) =>
    b.addEventListener('click', () => {
      section = b.dataset.sec;
      render();
    }),
  );
  ({ mood: bindMood, tools: bindTools, encounter: bindEncounter, monsters: bindMonsters, notes: bindNotes, handouts: bindHandouts, library: (p) => bindLibrary(p, { addToEncounter }), table: bindTable })[section](panel);
  panel.scrollTop = scroll;
}

const seg = (id, options, current) =>
  `<div class="seg" id="${id}">${options.map(([v, l]) => `<button data-v="${v}" class="${v === current ? 'on' : ''}">${l}</button>`).join('')}</div>`;

function onSeg(panel, id, fn) {
  panel.querySelector(`#${id}`)?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (b) fn(b.dataset.v);
  });
}

// ---------------------------------------------------------------- atmosphere: fog, light, weather, sound, zones
function moodHtml() {
  const sc = currentScene();
  if (!sc) return '';
  const fog = sc.fog || { mode: 'off', light: 'day' };
  const amb = sc.ambience || { weather: 'none', sound: 'none' };
  const zones = sc.zones || [];
  const npcCount = (z) => Object.values(sc.tokens).filter((t) => t.zoneId === z.id).length;
  return `
    <div class="panel-box">
      <h3>Fog of war</h3>
      <p class="muted">Hide the map until the heroes explore it. “Heroes’ sight” reveals what their tokens can see, and walls block the view.</p>
      ${seg('fog-mode', [['off', 'Off'], ['manual', 'Reveal by hand'], ['vision', 'Heroes’ sight']], fog.mode)}
      <div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap">
        ${seg('fog-light', [['day', '☀️ Daylight'], ['dark', '🌑 Darkness']], fog.light)}
      </div>
      <p class="muted" style="margin-top:6px">${fog.light === 'dark' ? 'In darkness heroes see only lit areas (torches, campfires) and as far as their darkvision.' : 'In daylight heroes see everything that isn’t behind a wall.'}</p>
      ${fog.mode !== 'off' ? `<div class="row" style="gap:6px;flex-wrap:wrap">
        <button class="btn small" data-mood="brush">🖌 Fog brush</button>
        <button class="btn small" data-mood="reveal">Reveal all</button>
        <button class="btn small" data-mood="reset">Hide all</button>
        <label class="mini"><input type="checkbox" id="fog-preview" ${store.fogPreview ? 'checked' : ''}/> See as players</label>
      </div>` : ''}
    </div>
    <div class="panel-box">
      <h3>Weather</h3>
      <div class="chips">${Object.entries(WEATHER_LABELS).map(([k, l]) => `<button class="chip ${amb.weather === k ? 'on' : ''}" data-weather="${k}">${l}</button>`).join('')}</div>
      <h3 style="margin-top:12px">Ambient sound</h3>
      <div class="chips">${Object.entries(SOUND_LABELS).map(([k, l]) => `<button class="chip ${amb.sound === k ? 'on' : ''}" data-sound="${k}">${l}</button>`).join('')}</div>
      <p class="muted" style="margin-top:6px">Everyone hears it once they switch on 🔊 Sound at the top.</p>
    </div>
    <div class="panel-box">
      <h3>Zones</h3>
      <p class="muted">Draw an area and it fills with NPCs who wander inside it and never leave. Players double-click one to talk. ${store.ai?.claude ? 'They answer with Claude, in character.' : 'They answer with built-in lines (add a Claude key for real conversations).'}</p>
      <button class="btn small primary" data-mood="zone">⌂ Draw a zone</button>
      <ul class="zone-list">${zones.map((z) => `<li><span class="dot" style="background:${z.color}"></span><b>${esc(z.name)}</b><span class="muted">${npcCount(z)} people · ${esc(ZONE_THEMES[z.theme]?.label || '')}</span>
        <button class="btn small" data-zone-keep="${z.id}" title="Keep the people, stop the wandering">Free them</button><button class="btn small danger" data-zone-del="${z.id}">Remove</button></li>`).join('') || '<li class="muted">No zones on this scene yet.</li>'}</ul>
    </div>`;
}

function bindMood(panel) {
  const sc = currentScene();
  if (!sc) return;
  onSeg(panel, 'fog-mode', (mode) => send('fog:config', { sceneId: sc.id, mode }));
  onSeg(panel, 'fog-light', (light) => send('fog:config', { sceneId: sc.id, light }));
  panel.querySelector('#fog-preview')?.addEventListener('change', (e) => {
    store.fogPreview = e.target.checked;
    emit('fog-preview');
  });
  panel.querySelector('.gm-body').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.weather) send('ambience:set', { sceneId: sc.id, weather: b.dataset.weather });
    else if (b.dataset.sound) send('ambience:set', { sceneId: sc.id, sound: b.dataset.sound });
    else if (b.dataset.mood === 'reveal') send('fog:config', { sceneId: sc.id, revealAll: true });
    else if (b.dataset.mood === 'reset') send('fog:config', { sceneId: sc.id, reset: true });
    else if (b.dataset.mood === 'brush') setTool('fog');
    else if (b.dataset.mood === 'zone') setTool('zone');
    else if (b.dataset.zoneDel) send('zone:remove', { sceneId: sc.id, id: b.dataset.zoneDel });
    else if (b.dataset.zoneKeep) send('zone:remove', { sceneId: sc.id, id: b.dataset.zoneKeep, keepNpcs: true });
  });
}

// ---------------------------------------------------------------- generators
function toolsHtml() {
  return `
    <div class="panel-box">
      <div class="gen-buttons">
        <button class="btn" data-gen="npc">🧑 NPC</button>
        <button class="btn" data-gen="rumor">👂 Rumor</button>
        <button class="btn" data-gen="hook">🪝 Plot hook</button>
      </div>
      <div class="row"><span class="muted" style="flex:none;font-size:12px">Names</span>${seg('name-kind', [['people', 'People'], ['tavern', 'Taverns'], ['shop', 'Shops'], ['place', 'Places']], nameKind)}<button class="btn small" data-gen="names" style="flex:none">Go</button></div>
      <div class="row"><span class="muted" style="flex:none;font-size:12px">Loot</span>${seg('loot-tier', [['low', 'CR 0–4'], ['mid', 'CR 5–10'], ['high', 'CR 11+']], lootTier)}<button class="btn small" data-gen="loot" style="flex:none">Go</button></div>
    </div>
    ${results.length ? '' : '<div class="empty">Click a button for instant inspiration. Results can be shared in chat, saved to your notes, or (for NPCs) dropped on the map.</div>'}
    <div class="list">${results.map((r, k) => `<div class="gen-card">
      <div class="gen-card-title">${esc(r.title)}</div>
      <div class="gen-card-body">${r.html}</div>
      <div class="row" style="justify-content:flex-end;gap:6px">
        ${r.npc ? `<button class="btn small" data-act="npc-map" data-k="${k}">Add to map</button>` : ''}
        <button class="btn small" data-act="to-notes" data-k="${k}">Save to notes</button>
        <button class="btn small" data-act="to-chat" data-k="${k}">Share in chat</button>
      </div></div>`).join('')}</div>`;
}

function bindTools(panel) {
  onSeg(panel, 'name-kind', (v) => {
    nameKind = v;
    render();
  });
  onSeg(panel, 'loot-tier', (v) => {
    lootTier = v;
    render();
  });
  panel.querySelectorAll('[data-gen]').forEach((b) => b.addEventListener('click', () => generate(b.dataset.gen)));
  panel.querySelectorAll('[data-act]').forEach((b) =>
    b.addEventListener('click', () => {
      const r = results[Number(b.dataset.k)];
      if (b.dataset.act === 'to-chat') send('chat', { text: `${r.title}: ${r.text}` });
      if (b.dataset.act === 'to-notes') {
        store.notes = `${store.notes ? `${store.notes}\n\n` : ''}${r.title}\n${r.text}`;
        send('gm:notes', { text: store.notes });
        toast('Saved to your notes', 'good');
      }
      if (b.dataset.act === 'npc-map') {
        placeToken({ name: r.npc.name, kind: 'npc', hp: 9, maxHp: 9, ac: 11, color: '#7f8c8d' });
        toast(`${r.npc.name} added to the map`, 'good');
      }
    }),
  );
}

function generate(kind) {
  let card;
  if (kind === 'npc') {
    const n = npc();
    const cap = n.race[0].toUpperCase() + n.race.slice(1);
    card = {
      title: n.name,
      npc: n,
      html: `<b>${esc(cap)} ${esc(n.job)}</b><br>Has ${esc(n.look)}, ${esc(n.manner)}.<br><i>Secret:</i> ${esc(n.want)}.`,
      text: `${cap} ${n.job}. Has ${n.look}, ${n.manner}. Secret: ${n.want}.`,
    };
  } else if (kind === 'names') {
    const list = names(nameKind);
    card = { title: { people: 'Names', tavern: 'Tavern names', shop: 'Shop names', place: 'Place names' }[nameKind], html: list.map(esc).join('<br>'), text: list.join(', ') };
  } else if (kind === 'loot') {
    const l = loot(lootTier);
    const coins = Object.entries(l.coins).map(([k, v]) => `${v} ${k}`).join(', ');
    card = { title: 'Treasure', html: `<b>${esc(coins)}</b>${l.items.length ? `<br>${l.items.map(esc).join('<br>')}` : ''}`, text: [coins, ...l.items].join('; ') };
  } else if (kind === 'rumor') {
    const t = rumor();
    card = { title: 'Rumor', html: esc(t), text: t };
  } else {
    const t = hook();
    card = { title: 'Plot hook', html: esc(t), text: t };
  }
  results.unshift(card);
  results = results.slice(0, 12);
  render();
}

// ---------------------------------------------------------------- encounter builder
function partyOnMap() {
  const s = store.scenes[store.activeScene];
  return s ? Object.values(s.tokens).filter((t) => t.kind === 'pc') : [];
}

function encounterHtml() {
  const party = partyOnMap();
  const size = partySizeOverride ?? (party.length || 4);
  const rows = encounter
    .map((e, k) => {
      const m = findMonster(e.name);
      return `<div class="enc-row"><b>${esc(e.name)}</b><span class="muted">CR ${crLabel(m.cr)}</span>
        <span class="row" style="flex:none;gap:4px"><button class="btn small" data-dec="${k}">−</button><span class="enc-count">${e.count}</span><button class="btn small" data-inc="${k}">+</button></span></div>`;
    })
    .join('');
  const rating = rateEncounter(encounter.map((e) => ({ cr: findMonster(e.name).cr, count: e.count })), { level: partyLevel, size });
  const colors = { Trivial: '#7f8c8d', Easy: '#5fc77a', Medium: '#e0b84a', Hard: '#e8873d', Deadly: '#e05a4a', '—': '#555' };
  const t = rating.thresholds;
  const max = Math.max(t.deadly * 1.25, rating.adjusted);
  return `
    <div class="panel-box">
      <div class="grid2">
        <label>Party level<input type="number" id="party-level" min="1" max="10" value="${partyLevel}" /></label>
        <label>Party size<input type="number" id="party-size" min="1" max="8" value="${size}" /></label>
      </div>
      <div class="muted" style="font-size:12px" id="party-line">${party.length ? `${party.length} hero${party.length === 1 ? '' : 'es'} on the map: ${party.map((p) => esc(p.name)).join(', ')}` : 'No heroes on the map yet. The simulator needs them.'}</div>
    </div>
    <div class="panel-box">
      <div class="row"><select id="enc-add"><option value="">＋ Add a monster…</option><optgroup label="SRD">${MONSTERS.map((m) => `<option value="${esc(m.name)}">${esc(m.name)} (CR ${crLabel(m.cr)})</option>`).join('')}</optgroup>${(store.library || []).filter((p) => p.monsters.length).map((p) => `<optgroup label="${esc(p.name)}">${p.monsters.slice(0, 400).map(([n, cr]) => `<option value="${esc(n)}">${esc(n)} (CR ${crLabel(cr)})</option>`).join('')}</optgroup>`).join('')}</select></div>
      <div class="row" style="gap:6px"><span class="muted" style="font-size:12px;flex:none">Random:</span>${['Easy', 'Medium', 'Hard', 'Deadly'].map((d) => `<button class="btn small" data-random="${d}">${d}</button>`).join('')}</div>
      ${rows || '<div class="empty" style="padding:6px">Add monsters or roll a random encounter.</div>'}
      ${encounter.length ? `
        <div class="enc-rating"><span style="color:${colors[rating.rating]}">${rating.rating}</span><small>${rating.adjusted.toLocaleString()} adjusted XP · ${rating.xp.toLocaleString()} XP total (${rating.xpEach.toLocaleString()} each)</small></div>
        <div class="enc-meter">${['easy', 'medium', 'hard', 'deadly'].map((k) => `<i style="left:${(t[k] / max) * 100}%" title="${k}: ${t[k]}"></i>`).join('')}<b style="width:${Math.min(100, (rating.adjusted / max) * 100)}%;background:${colors[rating.rating]}"></b></div>
        <div class="enc-legend"><span>Easy ${t.easy}</span><span>Medium ${t.medium}</span><span>Hard ${t.hard}</span><span>Deadly ${t.deadly}</span></div>
        <div class="row"><button class="btn" id="enc-test">📊 Test in simulator</button><button class="btn primary" id="enc-place">Place on map</button></div>
        <label class="check"><input type="checkbox" id="enc-hidden" /> Place hidden (ambush)</label>
        <p class="muted" style="font-size:12px;margin:0">Monsters appear around the middle of your current view.</p>
        <div class="row"><button class="btn small" id="enc-save">💾 Save for later</button></div>
        <div id="enc-result">${lastTest ? simHtml(lastTest) : ''}</div>` : ''}
    </div>
    <div class="panel-box">
      <div class="section-title">Saved encounters</div>
      ${(store.encounters || []).length ? `<div class="list">${store.encounters.map((e) => `<div class="list-item" style="cursor:default">
        <div class="grow"><div class="title">${esc(e.name)}</div><div class="sub">${e.monsters.map(([n, c]) => `${c}× ${esc(n)}`).join(', ')}${e.level ? ` · party level ${e.level}` : ''}</div></div>
        <div class="row" style="flex:none;gap:4px">
          <button class="btn small" data-enc-load="${e.id}" title="Open it in the builder above">Open</button>
          <button class="btn small primary" data-enc-drop="${e.id}" title="Put these monsters on the map now">Place</button>
          <button class="btn small danger" data-enc-del="${e.id}" title="Delete">✕</button>
        </div></div>`).join('')}</div>` : '<div class="empty" style="padding:6px">Build an encounter above and save it. Saved ones are kept with this table, ready to drop on any map.</div>'}
    </div>`;
}

function renderPartyLine() {
  const line = $('#party-line');
  if (!line) return;
  const party = partyOnMap();
  line.textContent = party.length ? `${party.length} hero${party.length === 1 ? '' : 'es'} on the map: ${party.map((p) => p.name).join(', ')}` : 'No heroes on the map yet. The simulator needs them.';
}

function simHtml(res) {
  if (res.error) return `<div class="sim-card"><span class="muted">${esc(res.error)}</span></div>`;
  const pct = (v) => `${Math.round(v * 100)}%`;
  const colors = { Easy: '#5fc77a', Medium: '#e0b84a', Hard: '#e8873d', Deadly: '#e05a4a' };
  return `<div class="sim-card">
    <div class="sim-verdict" style="color:${colors[res.verdict]}">Simulator says: ${res.verdict}</div>
    <div class="sim-line"><b>${pct(res.winRate)}</b> party wins over ${res.runs} fights · about <b>${res.avgRounds.toFixed(1)}</b> rounds · <b>${pct(res.partyHpLeft)}</b> HP left</div>
    ${res.downs.map((d) => `<div class="sim-bar"><span>${esc(d.name)} goes down</span><i style="--w:${pct(d.rate)}"></i><b>${pct(d.rate)}</b></div>`).join('')}
  </div>`;
}

function randomEncounter(difficulty) {
  const size = partySizeOverride ?? (partyOnMap().length || 4);
  const target = rateEncounter([], { level: partyLevel, size }).thresholds[difficulty.toLowerCase()];
  const ceiling = difficulty === 'Deadly' ? target * 1.4 : rateEncounter([], { level: partyLevel, size }).thresholds[{ Easy: 'medium', Medium: 'hard', Hard: 'deadly' }[difficulty]];
  for (let attempt = 0; attempt < 200; attempt++) {
    const pool = MONSTERS.filter((m) => CR_XP[m.cr] <= ceiling);
    const leader = pool[Math.floor(Math.random() * pool.length)];
    const minion = pool.filter((m) => m.cr <= leader.cr)[Math.floor(Math.random() * pool.filter((m) => m.cr <= leader.cr).length)];
    const list = [{ name: leader.name, count: 1 }];
    if (minion.name !== leader.name) list.push({ name: minion.name, count: 0 });
    for (let k = 0; k < 7; k++) {
      const rate = () => rateEncounter(list.filter((e) => e.count).map((e) => ({ cr: findMonster(e.name).cr, count: e.count })), { level: partyLevel, size }).adjusted;
      if (rate() >= target) break;
      list[list.length - 1].count++;
      if (rate() >= ceiling) {
        list[list.length - 1].count--;
        break;
      }
    }
    const final = list.filter((e) => e.count);
    const adj = rateEncounter(final.map((e) => ({ cr: findMonster(e.name).cr, count: e.count })), { level: partyLevel, size }).adjusted;
    if (adj >= target && adj < ceiling) return final;
  }
  return [{ name: 'Goblin', count: Math.max(1, size) }];
}

function addToEncounter(name) {
  const row = encounter.find((x) => x.name === name);
  if (row) row.count++;
  else encounter.push({ name, count: 1 });
  lastTest = null;
  section = 'encounter';
  render();
  toast(`${name} added to the encounter`, 'good');
}

function bindEncounter(panel) {
  panel.querySelector('#party-level').addEventListener('change', (e) => {
    partyLevel = Math.max(1, Math.min(10, Number(e.target.value) || 1));
    lastTest = null;
    render();
  });
  panel.querySelector('#party-size').addEventListener('change', (e) => {
    partySizeOverride = Math.max(1, Math.min(8, Number(e.target.value) || 1));
    render();
  });
  panel.querySelector('#enc-add').addEventListener('change', (e) => {
    const name = e.target.value;
    if (!name) return;
    const row = encounter.find((x) => x.name === name);
    if (row) row.count++;
    else encounter.push({ name, count: 1 });
    lastTest = null;
    render();
  });
  panel.querySelectorAll('[data-inc]').forEach((b) => b.addEventListener('click', () => {
    encounter[b.dataset.inc].count = Math.min(20, encounter[b.dataset.inc].count + 1);
    lastTest = null;
    render();
  }));
  panel.querySelectorAll('[data-dec]').forEach((b) => b.addEventListener('click', () => {
    encounter[b.dataset.dec].count--;
    encounter = encounter.filter((x) => x.count > 0);
    lastTest = null;
    render();
  }));
  panel.querySelectorAll('[data-random]').forEach((b) => b.addEventListener('click', () => {
    encounter = randomEncounter(b.dataset.random);
    lastTest = null;
    render();
  }));
  const list = () => encounter.map((e) => [e.name, e.count]);
  panel.querySelector('#enc-test')?.addEventListener('click', async () => {
    $('#enc-result').innerHTML = '<div class="muted">Simulating…</div>';
    const c = store.viewScene === store.activeScene ? board.viewCenter() : { x: 0, y: 0 };
    lastTest = await request('encounter:test', { monsters: list(), x: c.x, y: c.y, runs: 200 });
    $('#enc-result').innerHTML = simHtml(lastTest);
  });
  panel.querySelector('#enc-save')?.addEventListener('click', async () => {
    const guess = `${encounter.map((e) => e.name).slice(0, 2).join(' & ')}${encounter.length > 2 ? ' & co.' : ''}`;
    const f = await modal(`<h2>Save this encounter</h2>
      <label style="display:block;margin-top:10px">Name<input name="name" maxlength="50" value="${esc(guess)}" placeholder="Ambush at the bridge" required /></label>
      <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary">Save</button></div>`);
    if (!f) return;
    const r = await request('encounter:save', { name: f.get('name'), monsters: list(), level: partyLevel });
    toast(r?.error || 'Encounter saved', r?.error ? 'error' : 'good');
  });
  const saved = (id) => (store.encounters || []).find((e) => e.id === id);
  panel.querySelectorAll('[data-enc-load]').forEach((b) => b.addEventListener('click', () => {
    const e = saved(b.dataset.encLoad);
    encounter = e.monsters.filter(([n]) => findMonster(n)).map(([name, count]) => ({ name, count }));
    if (e.level) partyLevel = e.level;
    lastTest = null;
    render();
  }));
  panel.querySelectorAll('[data-enc-drop]').forEach((b) => b.addEventListener('click', () => {
    const e = saved(b.dataset.encDrop);
    const c = board.viewCenter();
    send('encounter:place', { sceneId: store.viewScene, monsters: e.monsters, x: c.x, y: c.y, hidden: false });
    toast(`${e.name} placed`, 'good');
  }));
  panel.querySelectorAll('[data-enc-del]').forEach((b) => b.addEventListener('click', () => send('encounter:delete', { id: b.dataset.encDel })));
  panel.querySelector('#enc-place')?.addEventListener('click', () => {
    const c = board.viewCenter();
    send('encounter:place', { sceneId: store.viewScene, monsters: list(), x: c.x, y: c.y, hidden: $('#enc-hidden').checked });
    toast('Encounter placed', 'good');
  });
}

// ---------------------------------------------------------------- monster lookup
const MON_SHOWN = 60;
function monstersHtml() {
  const all = [...MONSTERS, ...libraryMonsters()];
  const found = filterMonsters(all, { q: monsterQuery, ...monsterFilter });
  const types = [...new Set(all.map(typeOf).filter(Boolean))].sort();
  const sizes = [...new Set(all.map((m) => m.size || 1))].sort();
  const sources = ['SRD', ...new Set(all.map((m) => m.pack).filter(Boolean))];
  const pick = (key, label, opts) => `<select data-monf="${key}" aria-label="${label}"><option value="">${label}</option>${opts.map(([v, n]) => `<option value="${esc(String(v))}" ${String(v) === String(monsterFilter[key]) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  const narrowed = monsterQuery || Object.values(monsterFilter).some(Boolean);
  const keyOf = (m) => `${m.packId || ''}|${m.name}`;
  return `<input id="mon-search" placeholder="Search monsters…" value="${esc(monsterQuery)}" />
    <div class="mon-filters">
      ${pick('type', 'Any type', types.map((t) => [t, t[0].toUpperCase() + t.slice(1)]))}
      ${pick('size', 'Any size', sizes.map((n) => [n, SIZE_LABEL[n]]))}
      ${pick('cr', 'Any challenge', CR_BANDS.map(([k, n]) => [k, n]))}
      ${pick('source', 'Any source', sources.map((x) => [x, x === 'SRD' ? 'Built in (SRD)' : x]))}
    </div>
    <div class="mon-count"><span>${found.length} monster${found.length === 1 ? '' : 's'}${found.length > MON_SHOWN ? `, showing the first ${MON_SHOWN}` : ''}</span>${narrowed ? '<button class="btn small" id="mon-clear">Clear filters</button>' : ''}</div>
    <div class="list">${found.slice(0, MON_SHOWN).map((m) => {
      const open = openMonster === keyOf(m);
      return `<div class="mon ${open ? 'open' : ''}">
      <button class="mon-head" data-mon="${esc(keyOf(m))}"><b>${esc(m.name)}</b><span class="muted">CR ${crLabel(m.cr)}${CR_XP[m.cr] ? ` · ${CR_XP[m.cr]} XP` : ''}</span></button>
      ${open ? `<div class="statblock">
        ${m.pack ? `<div class="muted" id="mon-more">Loading from ${esc(m.pack)}…</div>` : statsHtml(m)}
        <div class="row" style="margin-top:6px"><button class="btn small primary" data-place="${esc(m.name)}">Add to map</button><button class="btn small" data-addenc="${esc(m.name)}">Add to encounter</button></div>
      </div>` : ''}
    </div>`;
    }).join('') || '<div class="empty">No monsters match. Try clearing a filter.</div>'}</div>`;
}

function statsHtml(m) {
  return `<div class="sb-row"><span><b>AC</b> ${m.ac}</span><span><b>HP</b> ${m.hp}</span><span><b>Speed</b> ${m.speed} ft</span><span><b>Init</b> ${m.initMod >= 0 ? '+' : ''}${m.initMod}</span></div>
        <div class="sb-row"><span><b>Size</b> ${SIZE_LABEL[m.size || 1]}</span>${typeOf(m) ? `<span><b>Type</b> ${typeOf(m)}</span>` : ''}</div>
        <div class="sb-title">Actions</div>
        ${m.attacks.map((a) => `<div class="sb-atk"><b>${esc(a.name)}.</b> ${a.range > 1 ? `Ranged, ${a.range * 5} ft` : 'Melee, 5 ft'}. +${a.bonus} to hit. Hit: ${esc(a.damage)} damage${a.count > 1 ? ` (${a.count} times per turn)` : ''}.</div>`).join('')}`;
}

function bindMonsters(panel) {
  const input = panel.querySelector('#mon-search');
  input.addEventListener('input', () => {
    monsterQuery = input.value;
    render();
    const again = $('#mon-search');
    again.focus();
    again.setSelectionRange(again.value.length, again.value.length);
  });
  panel.querySelectorAll('[data-monf]').forEach((x) => x.addEventListener('change', () => {
    monsterFilter[x.dataset.monf] = x.value;
    render();
  }));
  panel.querySelector('#mon-clear')?.addEventListener('click', () => {
    monsterQuery = '';
    monsterFilter = { type: '', size: '', cr: '', source: '' };
    render();
  });
  // an imported monster's full stats stay on the server until you open it
  const more = panel.querySelector('#mon-more');
  if (more) {
    const [packId, ...rest] = openMonster.split('|');
    request('library:get', { id: packId, kind: 'monsters' }).then((res) => {
      const m = res?.list?.find((x) => x.name === rest.join('|'));
      if (more.isConnected) more.outerHTML = m ? statsHtml(m) : '<div class="muted">Could not load this one.</div>';
    });
  }
  panel.querySelectorAll('[data-mon]').forEach((b) => b.addEventListener('click', () => {
    openMonster = openMonster === b.dataset.mon ? null : b.dataset.mon;
    render();
  }));
  panel.querySelectorAll('[data-place]').forEach((b) => b.addEventListener('click', () => {
    const c = board.viewCenter();
    send('encounter:place', { sceneId: store.viewScene, monsters: [[b.dataset.place, 1]], x: c.x, y: c.y });
  }));
  panel.querySelectorAll('[data-addenc]').forEach((b) => b.addEventListener('click', () => {
    const row = encounter.find((x) => x.name === b.dataset.addenc);
    if (row) row.count++;
    else encounter.push({ name: b.dataset.addenc, count: 1 });
    lastTest = null;
    toast(`${b.dataset.addenc} added to the encounter`, 'good');
  }));
}

// ---------------------------------------------------------------- notes
function notesHtml() {
  return `<p class="muted" style="margin:0;font-size:12.5px">Private to you. Saves automatically.</p>
    <textarea id="gm-notes" class="notes" placeholder="Session prep, NPC names, what the party promised the innkeeper…">${esc(store.notes || '')}</textarea>
    <div class="muted" id="notes-status" style="font-size:12px;text-align:right"></div>`;
}

function bindNotes(panel) {
  const ta = panel.querySelector('#gm-notes');
  ta.addEventListener('input', () => {
    store.notes = ta.value;
    $('#notes-status').textContent = 'Saving…';
    clearTimeout(notesTimer);
    notesTimer = setTimeout(() => {
      send('gm:notes', { text: store.notes });
      const st = $('#notes-status');
      if (st) st.textContent = 'Saved';
    }, 700);
  });
}

// ---------------------------------------------------------------- handouts
function handoutsHtml() {
  const list = store.handouts || [];
  return `<button class="btn primary" id="new-handout">＋ New handout</button>
    <p class="muted" style="margin:0;font-size:12.5px">Letters, maps, clues and pictures. Write them ahead of time, then reveal them at the right moment. They pop up on every player's screen.</p>
    <div class="list">${list.map((h) => `<div class="list-item" style="cursor:default">
      ${h.img ? `<span class="dot" style="background-image:url('${esc(h.img)}');border-radius:6px"></span>` : '<span class="dot" style="background:#3a3326;border-radius:6px">📜</span>'}
      <div class="grow"><div class="title">${esc(h.title)}</div><div class="sub">${h.shared ? (h.to?.length ? `✅ Only ${h.to.map((p) => esc(store.players[p]?.name || '?')).join(', ')}` : '✅ Everyone can see this') : 'Hidden from players'}</div></div>
      <div class="row" style="flex:none;gap:4px">
        <button class="btn small ${h.shared ? '' : 'primary'}" data-share="${h.id}" data-on="${h.shared ? 0 : 1}">${h.shared ? 'Hide' : 'Reveal'}</button>
        <button class="btn small" data-edit="${h.id}">Edit</button>
        <button class="btn small danger" data-del="${h.id}">✕</button>
      </div></div>`).join('') || '<div class="empty">No handouts yet.</div>'}</div>`;
}

async function handoutForm(h = {}) {
  let img = h.img || null;
  const f = await modal(`<h2>${h.id ? 'Edit handout' : 'New handout'}</h2>
    <div style="display:grid;gap:10px;margin-top:10px">
      <label>Title<input name="title" maxlength="80" value="${esc(h.title || '')}" placeholder="A letter sealed with black wax" required /></label>
      <label>Text<textarea name="body" rows="7" placeholder="My dearest Elsa, the shipment arrives at midnight…">${esc(h.body || '')}</textarea></label>
      <label>Picture (optional)<input type="file" id="ho-img" accept="image/png,image/jpeg,image/webp,image/gif" /></label>
      ${img ? '<label class="check"><input type="checkbox" name="clearImg" /> Remove current picture</label>' : ''}
    </div>
    <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary" value="ok">Save</button></div>`);
  if (!f) return;
  const file = $('#ho-img')?.files?.[0];
  if (file) {
    try {
      img = await uploadImage(file, store.code);
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  if (f.get('clearImg')) img = null;
  send('handout:save', { id: h.id, title: f.get('title'), body: f.get('body'), img });
}

function bindHandouts(panel) {
  panel.querySelector('#new-handout').addEventListener('click', () => handoutForm());
  panel.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => handoutForm(store.handouts.find((h) => h.id === b.dataset.edit))));
  panel.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.on !== '1') return send('handout:share', { id: b.dataset.share, shared: false });
    const players = Object.values(store.players || {}).filter((p) => !p.isGM);
    if (!players.length) return send('handout:share', { id: b.dataset.share, shared: true });
    const f = await modal(`<h2>Who gets this handout?</h2>
      <div class="list" style="margin-top:10px">
        <label class="check"><input type="radio" name="who" value="all" checked /> Everyone</label>
        <label class="check"><input type="radio" name="who" value="some" /> Only some players:</label>
        <div style="padding-left:24px;display:grid;gap:6px">${players.map((p) => `<label class="check"><input type="checkbox" name="to" value="${esc(p.id)}" /> <span class="dot" style="background:${p.color};width:10px;height:10px"></span> ${esc(p.name)}${p.online ? '' : ' <small class="muted">(away)</small>'}</label>`).join('')}</div>
      </div>
      <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary">Reveal</button></div>`, {
      onOpen(dlg) {
        dlg.querySelectorAll('[name=to]').forEach((c) => c.addEventListener('change', () => (dlg.querySelector('[name=who][value=some]').checked = true)));
      },
    });
    if (!f) return;
    const to = f.get('who') === 'some' ? f.getAll('to') : [];
    if (f.get('who') === 'some' && !to.length) return toast('Pick at least one player', 'error');
    send('handout:share', { id: b.dataset.share, shared: true, to });
  }));
  panel.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    const h = store.handouts.find((x) => x.id === b.dataset.del);
    const f = await modal(`<h2>Delete “${esc(h.title)}”?</h2><div class="actions"><button class="btn" value="cancel">Keep it</button><button class="btn danger">Delete</button></div>`);
    if (f) send('handout:delete', { id: h.id });
  }));
}

export function showHandout(h) {
  modal(`<div class="handout">
      <h2>${esc(h.title)}</h2>
      ${h.img ? `<img src="${esc(h.img)}" alt="" />` : ''}
      ${h.body ? `<div class="handout-body">${esc(h.body)}</div>` : ''}
    </div>
    <div class="actions"><button class="btn primary" value="cancel">Close</button></div>`);
}

function showHandoutList() {
  const list = (store.handouts || []).filter((h) => h.shared);
  if (!list.length) return toast('No handouts yet');
  if (list.length === 1) return showHandout(list[0]);
  modal(`<h2>Handouts</h2><div class="list" style="margin-top:10px">${list.map((h) => `<button type="button" class="list-item" data-open="${h.id}" style="width:100%;text-align:left">
      <div class="grow"><div class="title">${esc(h.title)}</div></div></button>`).join('')}</div>
    <div class="actions"><button class="btn" value="cancel">Close</button></div>`, {
    onOpen(dlg) {
      dlg.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
        dlg.close();
        setTimeout(() => showHandout(list.find((h) => h.id === b.dataset.open)), 50);
      }));
    },
  });
}

function renderHandoutButton() {
  const n = (store.handouts || []).filter((h) => h.shared).length;
  const b = $('#handouts-btn');
  b.hidden = !n;
  b.textContent = `📜 Handouts (${n})`;
}

// ---------------------------------------------------------------- table tools
function tableHtml() {
  return `
    <div class="panel-box">
      <b>Session timer</b>
      <div class="row"><span class="timer-big" id="timer-big">${timerText() || 'Not running'}</span>
        ${store.session ? '<button class="btn small" data-timer="stop" style="flex:none">Stop</button>' : '<button class="btn small primary" data-timer="start" style="flex:none">Start</button>'}</div>
    </div>
    <div class="panel-box">
      <b>Session recap</b>
      <p class="muted" style="margin:0;font-size:12px">A summary of what happened, from the chat: fights, who fell, big rolls, spells. It goes to everyone in the Journal tab.</p>
      <label class="check"><input type="checkbox" id="recap-auto" ${store.recap?.auto ? 'checked' : ''}/> Write one automatically when I stop the session timer</label>
      <label class="check" title="${store.ai?.claude ? 'Claude writes it like a story. Uses this server’s AI key.' : 'This server has no AI key, so recaps are plain summaries.'}"><input type="checkbox" id="recap-ai" ${store.recap?.ai ? 'checked' : ''} ${store.ai?.claude ? '' : 'disabled'}/> Let Claude write it as a story ${store.ai?.claude ? '' : '<small class="muted">(needs an AI key on the server)</small>'}</label>
      <div class="row"><button class="btn small" id="recap-now">📜 Write a recap now</button></div>
    </div>
    <div class="panel-box">
      <b>Backup</b>
      <p class="muted" style="margin:0;font-size:12px">Save the whole campaign (maps, tokens, sheets, handouts, notes, library and pictures) as one file. Keep it somewhere safe; “Restore a table from a backup” on the start page brings it back, on this server or any other.</p>
      <div class="row"><button class="btn small" id="backup-now">⬇ Download backup</button></div>
    </div>
    <div class="panel-box">
      <b>Rest the party</b>
      <div class="row"><button class="btn" data-rest="short">☕ Short rest</button><button class="btn" data-rest="long">🌙 Long rest</button></div>
      <p class="muted" style="margin:0;font-size:12px">Short rest: each hero heals a quarter of their HP. Long rest: full HP and spell uses back, and unconscious, poisoned and exhausted are cleared.</p>
    </div>
    <div class="section-title">Conditions cheat sheet</div>
    <div class="list">${Object.entries(CONDITIONS_HELP).map(([k, v]) => `<details class="cond-help"><summary>${k}</summary><div>${esc(v)}</div></details>`).join('')}</div>`;
}

function bindTable(panel) {
  panel.querySelectorAll('[data-timer]').forEach((b) => b.addEventListener('click', () => send('session:timer', { action: b.dataset.timer })));
  panel.querySelectorAll('[data-rest]').forEach((b) => b.addEventListener('click', () => send('party:rest', { kind: b.dataset.rest })));
  const recapSettings = () => {
    store.recap = { auto: $('#recap-auto').checked, ai: $('#recap-ai').checked };
    send('recap:settings', store.recap);
  };
  $('#recap-auto')?.addEventListener('change', recapSettings);
  $('#recap-ai')?.addEventListener('change', recapSettings);
  $('#backup-now')?.addEventListener('click', () => {
    if (!store.gmKey) return toast('Open this table from the browser you created it in to download a backup.', 'error');
    const a = document.createElement('a');
    a.href = `/api/backup?table=${encodeURIComponent(store.code)}&key=${encodeURIComponent(store.gmKey)}`;
    document.body.append(a);
    a.click();
    a.remove();
  });
  $('#recap-now')?.addEventListener('click', async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    b.textContent = 'Writing…';
    const { request } = await import('./net.js');
    const r = await request('recap:write', {});
    b.disabled = false;
    b.textContent = '📜 Write a recap now';
    if (r?.error) toast(r.error, 'error');
    else toast('Recap added to the Journal for everyone.', 'good');
  });
}

function timerText() {
  if (!store.session?.startedAt) return '';
  const mins = Math.floor((Date.now() - store.session.startedAt) / 60000);
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}

function renderTimer() {
  const pill = $('#session-timer');
  const t = store.isGM ? timerText() : '';
  pill.hidden = !t;
  pill.textContent = `⏱ ${t}`;
  const big = $('#timer-big');
  if (big) big.textContent = t || 'Not running';
  if (store.isGM && section === 'table' && big && !!store.session !== !!big.dataset.on) big.dataset.on = store.session ? '1' : '';
}

export function setSession(session) {
  store.session = session;
  renderTimer();
  if (store.isGM && section === 'table') render();
}
