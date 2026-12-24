// The Classes page: browse every class, then its level table, features and subclasses.
import { $, esc } from './util.js';
import { siteNav } from './site.js';
import { emblem, classColor } from './emblems.js';
import { CLASSES, classTable, subclassLevel } from './shared/builder.js';
import { SUBCLASSES, SOURCES, wikiUrl } from './shared/subclasses.js';
import { ABILITIES, signed } from './shared/sheet.js';

siteNav('classes');
const root = $('#page');
const ab = (k) => ABILITIES.find((a) => a.key === k).name;
const KINDS = [['', 'All'], ['martial', 'Fighters'], ['half', 'Half casters'], ['full', 'Spellcasters']];
const kindOf = (c) => (c.caster === 'none' ? 'martial' : ['half', 'artificer'].includes(c.caster) ? 'half' : 'full');
let query = '';
let kind = '';
let source = '';

const sourceName = (s) => SOURCES[s];
const chip = (s) => `<span class="src ${s === 'SRD' ? 'free' : ''}" title="${esc(sourceName(s))}">${s === 'SRD' ? 'Free rules' : s}</span>`;

function hits() {
  const q = query.trim().toLowerCase();
  return CLASSES.filter((c) => !kind || kindOf(c) === kind).map((c) => {
    const named = !q || c.name.toLowerCase().includes(q);
    const subs = SUBCLASSES[c.key].filter((s) => (!source || s.source === source) && (named || `${s.name} ${sourceName(s.source)}`.toLowerCase().includes(q)));
    return { c, subs, show: (named && !source) || subs.length };
  }).filter((h) => h.show);
}

function renderList() {
  document.title = 'Classes — Emberhold';
  root.innerHTML = `<div class="page-head"><div><h1>Classes</h1><p>${CLASSES.length} classes and ${Object.values(SUBCLASSES).flat().length} subclasses. Pick one to see what it does at every level.</p></div></div>
    <div class="filter-bar">
      <input id="q" type="search" placeholder="Search classes, subclasses or books" value="${esc(query)}" aria-label="Search" />
      <div class="seg" id="kind">${KINDS.map(([k, l]) => `<button type="button" data-kind="${k}" class="${k === kind ? 'on' : ''}">${l}</button>`).join('')}</div>
      <select id="src" aria-label="Book"><option value="">Any book</option>${Object.entries(SOURCES).map(([k, l]) => `<option value="${k}" ${k === source ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    </div><div id="grid" class="class-grid"></div>`;
  renderGrid();
}
function renderGrid() {
  const narrowed = query.trim() || source;
  $('#grid').innerHTML = hits().map(({ c, subs }) => `<article class="class-card" style="--c:${classColor(c.key)}">
      <a class="class-card-main" href="#${c.key}">${emblem(c.key)}<h2>${c.name}</h2><p>${esc(c.blurb)}</p>
        <dl><div><dt>Best at</dt><dd>${c.primary.map((k) => k.toUpperCase()).join(', ')}</dd></div><div><dt>Hit die</dt><dd>d${c.hitDie}</dd></div><div><dt>Saves</dt><dd>${c.saves.map((k) => k.toUpperCase()).join(', ')}</dd></div></dl></a>
      <div class="class-card-subs">${narrowed ? subs.slice(0, 8).map((s) => `<a href="#${c.key}/${s.key}">${esc(s.name)}</a>`).join('') + (subs.length > 8 ? `<a href="#${c.key}">+${subs.length - 8} more</a>` : '') : `<a href="#${c.key}">${SUBCLASSES[c.key].length} subclasses</a>`}</div>
    </article>`).join('') || '<div class="empty-state"><b>Nothing matches that.</b><p>Try a shorter search, or a different book.</p></div>';
}

function renderClass(key, subKey) {
  const c = CLASSES.find((x) => x.key === key);
  if (!c) return renderList();
  document.title = `${c.name} — Emberhold`;
  const table = classTable(c);
  const maxSlot = table.reduce((m, r) => Math.max(m, r.slots.reduce((n, v, i) => (v ? i + 1 : n), 0)), 0);
  const subs = SUBCLASSES[key];
  const kit = c.kits[0];
  root.innerHTML = `<a class="crumb" href="#">← All classes</a>
    <header class="class-hero" style="--c:${classColor(key)}">${emblem(key)}<div><h1>${c.name}</h1><p>${esc(c.blurb)}</p></div>
      <a class="btn primary" href="/characters?class=${key}#new">Build a ${c.name.toLowerCase()}</a></header>
    <nav class="jump"><a href="#${key}" data-jump="facts">Basics</a><a href="#${key}" data-jump="table">Level table</a><a href="#${key}" data-jump="features">Features</a><a href="#${key}" data-jump="subs">Subclasses (${subs.length})</a></nav>
    <section id="facts" class="fact-row">
      <div><small>Hit die</small><b>d${c.hitDie}</b></div><div><small>Best abilities</small><b>${c.primary.map(ab).join(', ')}</b></div>
      <div><small>Saving throws</small><b>${c.saves.map(ab).join(', ')}</b></div><div><small>Skills</small><b>Pick ${c.skillCount} ${c.skills === 'any' ? 'of any skill' : `from ${c.skills.length}`}</b></div>
      <div><small>Subclass at</small><b>Level ${subclassLevel(c)}</b></div><div class="wide"><small>Starting gear</small><b>${esc(kit.gear)}</b></div></section>
    <section id="table"><h2>What you get at each level</h2><div class="table-scroll"><table class="level-table"><thead><tr><th>Level</th><th>Bonus</th><th>Features</th>${Array.from({ length: maxSlot }, (_, i) => `<th title="Spell slots, level ${i + 1}">${i + 1}${['st', 'nd', 'rd'][i] || 'th'}</th>`).join('')}</tr></thead>
      <tbody>${table.map((r) => `<tr><th>${r.level}</th><td>${signed(r.prof)}</td><td>${esc(r.features.join(', ')) || '<span class="dash">–</span>'}</td>${r.slots.slice(0, maxSlot).map((v) => `<td>${v || '<span class="dash">–</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
    <section id="features"><h2>${c.name} features</h2><div class="feature-list">${[...c.features].sort((a, b) => a[0] - b[0]).map(([lv, n, d]) => `<div><span class="lv">${lv}</span><div><b>${esc(n)}</b><p>${esc(d)}</p></div></div>`).join('')}</div></section>
    <section id="subs"><h2>Subclasses</h2><p class="section-note">You choose one at level ${subclassLevel(c)}. Free-rules subclasses explain what each feature does. For the rest, the full rules are in the book named, or on the <a href="${wikiUrl(key)}" target="_blank" rel="noopener">5e wiki</a>.</p>
      <div class="sub-list">${subs.map((s) => `<details class="sub" id="sub-${s.key}" ${s.key === subKey ? 'open' : ''}><summary><b>${esc(s.name)}</b>${chip(s.source)}<span>${esc(s.text)}</span></summary>
        <div class="sub-body"><p class="muted">${esc(sourceName(s.source))}</p><ul>${s.features.map(([lv, n, d]) => `<li><span class="lv">${lv}</span><div><b>${esc(n)}</b>${d ? `<p>${esc(d)}</p>` : ''}</div></li>`).join('')}</ul>
        <a class="btn small" href="/characters?class=${key}&subclass=${s.key}#new">Build this ${c.name.toLowerCase()}</a></div></details>`).join('')}</div></section>`;
  if (subKey) $(`#sub-${subKey}`)?.scrollIntoView({ block: 'center' });
  else window.scrollTo(0, 0);
}

root.addEventListener('click', (e) => {
  const j = e.target.closest('[data-jump]');
  if (j) {
    e.preventDefault();
    $(`#${j.dataset.jump}`).scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const k = e.target.closest('[data-kind]');
  if (k) {
    kind = k.dataset.kind;
    root.querySelectorAll('[data-kind]').forEach((b) => b.classList.toggle('on', b === k));
    renderGrid();
  }
});
root.addEventListener('input', (e) => {
  if (e.target.id === 'q') query = e.target.value;
  else if (e.target.id === 'src') source = e.target.value;
  else return;
  renderGrid();
});
const route = () => {
  const [key, sub] = location.hash.slice(1).split('/');
  if (key) renderClass(key, sub);
  else renderList();
};
window.addEventListener('hashchange', route);
route();
