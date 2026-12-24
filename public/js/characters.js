// The Characters page: everyone you've made, a full view of each, and the builder.
import { $, esc, modal, toast, initials } from './util.js';
import { siteNav } from './site.js';
import { emblem, classColor } from './emblems.js';
import { mountBuilder, quickHero, openLevelUp } from './builder.js';
import { savedChars, saveChar, removeChar, charSummary, downloadChar, charToken, portraitIn } from './savedchars.js';
import { CLASSES, ANCESTRIES, BACKGROUNDS } from './shared/builder.js';
import { ABILITIES, SKILLS, cleanSheet, derive, signed } from './shared/sheet.js';
import { importCharacter } from './shared/sheetimport.js';
import { spellByName } from './shared/spells.js';
import { itemName } from './shared/gear.js';

siteNav('characters');
const root = $('#page');
const params = new URLSearchParams(location.search);
const table = (params.get('table') || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
const seat = params.get('seat') || '';
let query = '';
let building = false;

const classKey = (c) => c.sheet?.classKey || CLASSES.find((x) => x.name === c.sheet?.cls)?.key || '';
const face = (c) => (c.portrait ? `<span class="emblem" style="--c:${classColor(classKey(c))}"><img src="${esc(c.portrait)}" alt="" /></span>` : emblem(classKey(c)));
const go = (hash) => {
  if (location.hash === hash) route();
  else location.hash = hash;
};

// ---------------------------------------------------------------- list
function renderList() {
  document.title = 'Characters — Emberhold';
  const n = savedChars().length;
  root.innerHTML = `<div class="page-head"><div><h1>My characters</h1><p>${n ? `${n} saved in this browser, ready to bring to any table.` : 'Characters you make are saved in this browser, ready to bring to any table.'}</p></div>
      <div class="head-actions"><button type="button" class="btn" id="import">Import a file</button><input type="file" id="import-file" accept=".json,.txt" hidden /><a class="btn primary" href="#new">Create a character</a></div></div>
    ${n > 3 ? `<div class="filter-bar"><input id="q" type="search" placeholder="Search by name, class or species" aria-label="Search" value="${esc(query)}" /></div>` : ''}
    <div id="grid" class="char-grid"></div>`;
  renderGrid();
}
function renderGrid() {
  const q = query.trim().toLowerCase();
  const list = savedChars().filter((c) => `${c.name} ${charSummary(c)}`.toLowerCase().includes(q));
  $('#grid').innerHTML = list.map((c) => `<article class="char-card" style="--c:${classColor(classKey(c))}">
      <a class="char-main" href="#c/${esc(c.savedId)}">${face(c)}<div><h2>${esc(c.name || 'Unnamed')}</h2><p>${esc(charSummary(c))}</p><p class="muted">${c.maxHp ?? '–'} HP · AC ${c.ac ?? '–'}</p></div></a>
      <div class="char-acts">${c.build ? `<a href="#edit/${esc(c.savedId)}">Edit</a>` : `<a href="#c/${esc(c.savedId)}">View</a>`}<button type="button" data-act="level" data-id="${esc(c.savedId)}">Level up</button><button type="button" data-act="copy" data-id="${esc(c.savedId)}">Copy</button><button type="button" data-act="forget" data-id="${esc(c.savedId)}">Delete</button></div>
    </article>`).join('') || (query ? '<div class="empty-state"><b>No one matches that.</b></div>'
    : '<div class="empty-state"><b>No characters yet</b><p>It takes a few minutes, and you don’t need to know the rules. Good choices are filled in for you.</p><a class="btn primary" href="#new">Create your first character</a></div>');
}

// ---------------------------------------------------------------- one character
function renderOne(id) {
  const c = savedChars().find((x) => x.savedId === id);
  if (!c) return go('#');
  document.title = `${c.name} — Emberhold`;
  const s = cleanSheet(c.sheet || {});
  const d = derive(s);
  const block = (title, text) => (text?.trim() ? `<section class="panel"><h2>${title}</h2>${text.split('\n').filter(Boolean).map((l) => {
    const i = l.indexOf(':');
    return `<p>${i > 0 && i < 70 ? `<b>${esc(l.slice(0, i))}</b>${esc(l.slice(i))}` : esc(l)}</p>`;
  }).join('')}</section>` : '');
  const who = (b) => {
    const facts = [['Alignment', b.alignment], ['Age', b.age], ['Height', b.height], ['Faith', b.faith]].filter(([, v]) => v);
    const lines = [['Looks', b.look], ['Personality', b.personality], ['Ideal', b.ideal], ['Bond', b.bond], ['Flaw', b.flaw], ['Backstory', b.backstory]].filter(([, v]) => v);
    return facts.length || lines.length ? `<section class="panel"><h2>About</h2>${facts.length ? `<p>${facts.map(([k, v]) => `<b>${k}:</b> ${esc(v)}`).join(' · ')}</p>` : ''}${lines.map(([k, v]) => `<p style="white-space:pre-line"><b>${k}:</b> ${esc(v)}</p>`).join('')}</section>` : '';
  };
  root.innerHTML = `<a class="crumb" href="#">← My characters</a>
    <header class="class-hero" style="--c:${classColor(classKey(c))}">${face(c)}<div><h1 class="hero-name">${esc(c.name)}</h1><p>${esc(charSummary(c))}</p></div>
      <div class="head-actions">${c.build ? `<a class="btn" href="#edit/${esc(id)}">Edit</a>` : `<button type="button" class="btn" data-act="rename" data-id="${esc(id)}">Rename</button>`}<button type="button" class="btn" data-act="download" data-id="${esc(id)}">Download</button><button type="button" class="btn primary" data-act="level" data-id="${esc(id)}">Level up</button></div></header>
    <div class="stat-row">${ABILITIES.map((a) => `<div><small>${a.name}</small><b>${signed(d.mods[a.key])}</b><span>${s.abilities[a.key]}</span></div>`).join('')}</div>
    <div class="fact-row"><div><small>Hit points</small><b>${c.maxHp ?? '–'}</b></div><div><small>Armor class</small><b>${c.ac ?? '–'}</b></div><div><small>Initiative</small><b>${signed(c.initMod || 0)}</b></div><div><small>Speed</small><b>${c.speed ?? 30} ft</b></div><div><small>Proficiency</small><b>${signed(d.prof)}</b></div><div><small>Passive perception</small><b>${d.passivePerception}</b></div>${d.spellDC === null ? '' : `<div><small>Spell save DC</small><b>${d.spellDC}</b></div>`}</div>
    <div class="sheet-view"><div>
      <section class="panel"><h2>Saving throws</h2><div class="sum-skills two">${ABILITIES.map((a) => `<div class="${s.saves.includes(a.key) ? 'trained' : ''}"><span>${a.name}</span><b>${signed(d.saves[a.key])}</b></div>`).join('')}</div></section>
      <section class="panel"><h2>Skills</h2><div class="sum-skills one">${SKILLS.map((k) => `<div class="${s.skills[k.key] ? 'trained' : ''}"><span>${k.name} <small>${k.ability.toUpperCase()}</small></span><b>${signed(d.skills[k.key])}</b></div>`).join('')}</div></section></div>
    <div>${c.attacks?.length ? `<section class="panel"><h2>Attacks</h2><div class="table-scroll"><table class="sum-table"><thead><tr><th>Name</th><th>To hit</th><th>Damage</th><th>Range</th></tr></thead><tbody>${c.attacks.map((a) => `<tr><th>${esc(a.name)}</th><td>${a.kind === 'heal' ? '–' : signed(a.bonus || 0)}</td><td>${esc(a.damage || '')}${a.kind === 'heal' ? ' healing' : ''}</td><td>${(a.range || 1) * 5} ft</td></tr>`).join('')}</tbody></table></div></section>` : ''}
      ${s.spellList.length ? `<section class="panel"><h2>Spells</h2>${s.spellList.map((n) => {
        const sp = spellByName(n);
        return `<details class="spell-line"><summary><b>${esc(n)}</b><small class="muted">${sp ? (sp.level ? `Level ${sp.level}` : 'Cantrip') : ''}</small></summary>${sp ? `<p>${esc(sp.text)}${sp.page ? ` <a href="${esc(sp.page)}" target="_blank" rel="noopener">Full rules</a>` : ''}</p>` : ''}</details>`;
      }).join('')}</section>` : ''}
      ${who(s.bio)}${block('Features', s.features)}${s.items?.length || s.inventory ? `<section class="panel"><h2>Equipment</h2><p>${(s.items || []).map((i) => `${i.on ? '<b>' : ''}${esc(itemName(i))}${i.n > 1 ? ` ×${i.n}` : ''}${i.on ? '</b>' : ''}`).join(', ')}</p>${s.inventory ? `<p>${esc(s.inventory)}</p>` : ''}<p class="muted">${['pp', 'gp', 'ep', 'sp', 'cp'].filter((k) => s.coins[k]).map((k) => `${s.coins[k]} ${k}`).join(', ') || 'No coins'}</p></section>` : ''}${block('Notes', s.notes)}</div></div>
    <p class="muted">At a table, find them under Tokens. Their sheet there also tracks hit points, spell slots and coins.</p>`;
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- making one
function renderMethods() {
  document.title = 'Create a character — Emberhold';
  root.innerHTML = `<a class="crumb" href="#">← My characters</a><div class="page-head"><div><h1>Create a character</h1><p>New to this? Either way works, and you can’t break anything.</p></div></div>
    <div class="method-grid"><a class="method" href="#build"><h2>Step by step</h2><p>One section at a time: class, background, species, abilities, equipment. Good picks are filled in, and every modifier is added up for you at the end.</p><span class="btn primary">Start building</span></a>
    <a class="method" href="#quick"><h2>Quick build</h2><p>Choose a class, a species and a background. We do the rest and you’re ready to play at level 1.</p><span class="btn">Start quick build</span></a></div>`;
}

const pick = { cls: 'fighter', ancestry: 'human', background: 'town-guard', name: '' };
function renderQuick() {
  document.title = 'Quick build — Emberhold';
  const of = (list) => list.filter((x) => (x.rules || '2014') === '2014' && x.key !== 'custom');
  const c = CLASSES.find((x) => x.key === pick.cls);
  const box = (key, title, list, text) => `<section class="panel quick"><small>${title}</small><div class="row"><select data-quick="${key}" aria-label="${title}">${[...new Set(list.map((x) => !!x.book))].map((book) => { const o = list.filter((x) => !!x.book === book).map((x) => `<option value="${x.key}" ${x.key === pick[key] ? 'selected' : ''}>${esc(x.name)}</option>`).join(''); return book ? `<optgroup label="From other books">${o}</optgroup>` : o; }).join('')}</select><button type="button" class="icon-btn" data-roll="${key}" title="Pick for me">🎲</button></div><p>${esc(text)}</p></section>`;
  root.innerHTML = `<a class="crumb" href="#new">← Create a character</a><div class="page-head"><div><h1>Quick build</h1><p>Three choices and a name.</p></div></div>
    <div class="quick-grid"><div>${box('cls', 'Class', CLASSES, c.blurb)}${box('ancestry', 'Species', of(ANCESTRIES), ANCESTRIES.find((x) => x.key === pick.ancestry).traits.join(' '))}${box('background', 'Background', of(BACKGROUNDS), BACKGROUNDS.find((x) => x.key === pick.background).text)}</div>
    <aside class="bx-side" style="--c:${classColor(pick.cls)}"><div class="bx-portrait">${emblem(pick.cls)}</div><input id="quick-name" maxlength="40" placeholder="Name your hero (or leave it to us)" value="${esc(pick.name)}" aria-label="Name" />
      <p class="bx-line">Level 1 ${esc(ANCESTRIES.find((x) => x.key === pick.ancestry).name)} ${c.name}</p><button type="button" class="btn primary" id="quick-go">Create character</button></aside></div>`;
}

// coins only change when the shopping does
const shopped = (b) => JSON.stringify([!!b.shop, b.shop ? b.cart : 0, b.shop ? b.gold : 0, b.background]);
function renderBuilder(old) {
  document.title = 'Create a character — Emberhold';
  building = true;
  mountBuilder(root, {
    state: old ? { ...old.build, name: old.name, bio: { ...old.sheet.bio }, portrait: old.portrait || '' } : null,
    preset: { cls: params.get('class'), subclass: params.get('subclass') },
    onDone: (t) => finished(old ? { ...t, savedId: old.savedId, sheet: { ...t.sheet, notes: old.sheet.notes, ...(shopped(old.build) === shopped(t.build) ? { coins: old.sheet.coins } : {}) } } : t),
    onCancel: async (started) => {
      if (started && !(await modal(`<h2>${old ? 'Leave without saving?' : 'Stop making this character?'}</h2><p class="muted">The choices you’ve made ${old ? 'here' : 'so far'} won’t be kept.</p><div class="actions"><button class="btn" value="cancel">Keep building</button><button class="btn danger">${old ? 'Leave' : 'Stop'}</button></div>`))) return;
      building = false;
      go(old ? `#c/${old.savedId}` : '#');
    },
  });
}

function finished(token) {
  building = false;
  let c;
  try {
    c = saveChar(token);
  } catch {
    return toast('This browser wouldn’t save it. Check that storage isn’t blocked or full.', 'error');
  }
  if (table && !token.savedId) {
    localStorage.setItem('emberhold:bring', JSON.stringify({ code: table, seat, savedId: c.savedId, at: Date.now() }));
    root.innerHTML = `<div class="empty-state done">${face(c)}<h1>${esc(c.name)} is ready</h1><p>They’re on the map at your table. Switch back to your table’s tab to play.</p>
      <p class="muted">Closed that tab? Open the table again and add them from Tokens, under your saved characters.</p><div class="row"><button type="button" class="btn primary" id="back-table">Back to the table</button><a class="btn" href="#c/${esc(c.savedId)}">See their sheet</a></div></div>`;
    $('#back-table').addEventListener('click', () => {
      window.close();
      setTimeout(() => (location.href = `/#${table}`), 300); // only runs if the tab couldn't close
    });
    return;
  }
  toast(`${c.name} is saved.`, 'good');
  go(`#c/${c.savedId}`);
}

// ---------------------------------------------------------------- events
root.addEventListener('click', async (e) => {
  const roll = e.target.closest('[data-roll]')?.dataset.roll;
  if (roll) {
    const list = { cls: CLASSES, ancestry: ANCESTRIES, background: BACKGROUNDS }[roll].filter((x) => (x.rules || '2014') === '2014' && x.key !== 'custom' && x.key !== pick[roll] && !x.book);
    pick[roll] = list[Math.floor(Math.random() * list.length)].key;
    return renderQuick();
  }
  if (e.target.id === 'quick-go') return finished({ ...quickHero(pick), color: classColor(pick.cls) });
  if (e.target.id === 'import') return $('#import-file').click();
  const b = e.target.closest('[data-act][data-id]');
  if (!b) return;
  const c = savedChars().find((x) => x.savedId === b.dataset.id);
  if (!c) return;
  const act = b.dataset.act;
  if (act === 'download') return downloadChar(c);
  if (act === 'copy') {
    saveChar({ ...charToken(c), portrait: c.portrait, build: c.build, name: `${c.name} (copy)`.slice(0, 40) });
    toast('Copied.', 'good');
  } else if (act === 'level') {
    if (!c.sheet?.level || !classKey(c)) return toast('Only characters made with the builder can level up here.', 'error');
    if (c.sheet.level >= 20) return toast('They’re already level 20.', 'error');
    const patch = await openLevelUp(c);
    if (!patch) return;
    saveChar({ ...c, ...patch });
  } else if (act === 'rename') {
    const f = await modal(`<h2>Rename</h2><label>Name<input name="name" maxlength="40" required value="${esc(c.name)}" /></label><div class="actions"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary">Save</button></div>`);
    if (!f?.get('name').trim()) return;
    saveChar({ ...c, name: f.get('name').trim() });
  } else if (act === 'forget') {
    if (!(await modal(`<h2>Delete ${esc(c.name || 'this character')}?</h2><p class="muted">They’ll be gone from this browser. Characters already placed at a table stay there.</p><div class="actions"><button class="btn" value="cancel">Keep</button><button class="btn danger">Delete</button></div>`))) return;
    removeChar(c.savedId);
  }
  route();
});
root.addEventListener('input', (e) => {
  if (e.target.id === 'q') {
    query = e.target.value;
    renderGrid();
  } else if (e.target.id === 'quick-name') pick.name = e.target.value;
});
root.addEventListener('change', async (e) => {
  if (e.target.dataset.quick) {
    pick[e.target.dataset.quick] = e.target.value;
    renderQuick();
  } else if (e.target.id === 'import-file' && e.target.files[0]) {
    try {
      const text = await e.target.files[0].text();
      const { source, found, ...r } = importCharacter(text);
      const c = saveChar({ kind: 'pc', color: '#e8a33d', hp: r.maxHp, initMod: derive(r.sheet).mods.dex, ...r, name: r.name || 'Imported hero', portrait: portraitIn(text) });
      toast(`${c.name} is saved.`, 'good');
      go(`#c/${c.savedId}`);
    } catch (err) {
      toast(err.message, 'error');
      e.target.value = '';
    }
  }
});
window.addEventListener('beforeunload', (e) => building && e.preventDefault());

function route() {
  const h = location.hash.slice(1);
  building = false;
  document.body.classList.toggle('building', h === 'build' || h.startsWith('edit/'));
  if (h === 'new') return params.get('class') ? go('#build') : renderMethods();
  if (h === 'build') return renderBuilder();
  if (h.startsWith('edit/')) {
    const c = savedChars().find((x) => x.savedId === h.slice(5));
    return c?.build ? renderBuilder(c) : go('#');
  }
  if (h === 'quick') return renderQuick();
  if (h.startsWith('c/')) return renderOne(h.slice(2));
  renderList();
}
window.addEventListener('hashchange', route);
route();
