// The table's library: add-on packs (monsters, spells, items, random tables) and the group's own books.
// Emberhold ships only the free SRD 5.1. Whatever a GM imports stays inside their table.
import { store, emit } from './store.js';
import { send, request } from './net.js';
import { $, esc, toast, modal } from './util.js';
import { parsePack, packCounts, docsFromText } from './shared/packs.js';
import { crLabel } from './shared/tables.js';

const KIND_LABEL = { monster: 'Monster', spell: 'Spell', item: 'Item', table: 'Table', doc: 'Book' };
const COUNT_LABEL = [['monsters', 'monster'], ['spells', 'spell'], ['items', 'item'], ['tables', 'table'], ['docs', 'section']];
// two search boxes (GM tab and Journal tab), each with its own state
const boxes = { lib: { query: '', hits: [], timer: null }, jlib: { query: '', hits: [], timer: null } };

export const countsText = (c) => COUNT_LABEL.filter(([k]) => c[k]).map(([k, one]) => `${c[k].toLocaleString()} ${one}${c[k] === 1 ? '' : 's'}`).join(', ');

/** Every monster the table can use: the built-in SRD ones plus imported ones. */
export function libraryMonsters() {
  return (store.library || []).flatMap((p) => p.monsters.map(([name, cr, size, type]) => ({ name, cr, size, type, pack: p.name, packId: p.id })));
}

// ---------------------------------------------------------------- GM section
export function libraryHtml() {
  const packs = store.library || [];
  return `
    <div class="panel-box lib-intro">
      <b>Bring your own books and add-ons</b>
      <p class="muted">Emberhold comes with the free SRD 5.1 rules only. Import content you own: monsters, spells, items and random tables (5etools or Foundry VTT files, or stat blocks pasted as text), and your books as text or PDF. It stays inside this table. Nothing is shared outside it, and players only see the packs you let them.</p>
      <div class="row"><label class="btn primary" style="flex:1;text-align:center">⬆ Import a file<input type="file" id="lib-file" accept=".json,.txt,.md,.markdown,.pdf,application/json,text/plain,text/markdown,application/pdf" hidden multiple /></label>
        <button class="btn" id="lib-paste">📋 Paste text</button></div>
    </div>
    <div class="panel-box">
      <input id="lib-search" placeholder="Search your library…" value="${esc(boxes.lib.query)}" />
      <div id="lib-results">${resultsHtml('lib')}</div>
    </div>
    <div class="panel-box">
      <div class="section-title">Packs in this table</div>
      ${packs.length ? `<div class="list">${packs.map((p) => `<div class="list-item lib-pack" style="cursor:default">
        <span class="dot lib-ico">${p.counts.docs ? '📘' : p.counts.monsters ? '🐉' : p.counts.tables ? '🎲' : '📦'}</span>
        <div class="grow"><div class="title">${esc(p.name)}</div><div class="sub">${countsText(p.counts)} · ${esc(p.source)}</div>
          ${p.tables.length ? `<div class="lib-tables">${p.tables.slice(0, 12).map((t) => `<button class="chip" data-roll="${esc(p.id)}" data-table="${esc(t)}" title="Roll on this table">🎲 ${esc(t)}</button>`).join('')}</div>` : ''}</div>
        <div class="row" style="flex:none;gap:4px">
          <button class="btn small ${p.shared ? 'primary' : ''}" data-lib-share="${p.id}" data-on="${p.shared ? 0 : 1}" title="${p.shared ? 'Players can browse this. Click to hide it.' : 'Only you can see this. Click to let players browse it.'}">${p.shared ? '👁 Players' : '🔒 GM only'}</button>
          <button class="btn small danger" data-lib-del="${p.id}" title="Remove">✕</button>
        </div></div>`).join('')}</div>` : '<div class="empty" style="padding:6px">Nothing imported yet.</div>'}
    </div>`;
}

function resultsHtml(key) {
  const { query, hits } = boxes[key];
  if (!query) return '';
  if (!hits.length) return '<div class="empty" style="padding:6px">Nothing found.</div>';
  return `<div class="list">${hits.map((h, k) => `<button type="button" class="list-item lib-hit" data-hit="${k}">
    <span class="lib-kind">${KIND_LABEL[h.kind]}</span>
    <div class="grow"><div class="title">${esc(h.name)}</div><div class="sub">${esc(h.pack)}${h.kind === 'monster' ? ` · CR ${crLabel(h.entry.cr)}` : h.kind === 'spell' ? ` · ${h.entry.level ? `level ${h.entry.level}` : 'cantrip'}` : ''}</div></div></button>`).join('')}</div>`;
}

export function bindLibrary(panel, { addToEncounter } = {}) {
  panel.querySelector('#lib-file').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    for (const f of files) await importFile(f);
  });
  panel.querySelector('#lib-paste').addEventListener('click', () => importPasted());
  bindSearch(panel, 'lib', { addToEncounter });
  panel.querySelectorAll('[data-lib-share]').forEach((b) => b.addEventListener('click', () => send('library:share', { id: b.dataset.libShare, shared: b.dataset.on === '1' })));
  panel.querySelectorAll('[data-lib-del]').forEach((b) => b.addEventListener('click', async () => {
    const p = store.library.find((x) => x.id === b.dataset.libDel);
    const f = await modal(`<h2>Remove “${esc(p.name)}”?</h2><p class="muted">Its ${countsText(p.counts)} leave this table. Monsters already on a map stay.</p>
      <div class="actions"><button class="btn" value="cancel">Keep it</button><button class="btn danger">Remove</button></div>`);
    if (f) send('library:remove', { id: p.id });
  }));
  panel.querySelectorAll('[data-roll]').forEach((b) => b.addEventListener('click', () => send('library:roll', { id: b.dataset.roll, table: b.dataset.table })));
}

function bindSearch(panel, key, opts) {
  const search = panel.querySelector(`#${key}-search`);
  if (!search) return;
  const st = boxes[key];
  search.addEventListener('input', () => {
    st.query = search.value.trim();
    clearTimeout(st.timer);
    st.timer = setTimeout(() => runSearch(key), 250);
  });
  panel.querySelector(`#${key}-results`).onclick = (e) => {
    const b = e.target.closest('[data-hit]');
    if (b) showEntry(st.hits[Number(b.dataset.hit)], opts);
  };
}

async function runSearch(key) {
  const st = boxes[key];
  st.hits = st.query ? (await request('library:search', { q: st.query }))?.hits || [] : [];
  const box = $(`#${key}-results`);
  if (box) box.innerHTML = resultsHtml(key);
}

function showEntry(h, { addToEncounter } = {}) {
  const e = h.entry;
  let body = '';
  if (h.kind === 'monster') {
    body = `<div class="sb-row"><span><b>AC</b> ${e.ac}</span><span><b>HP</b> ${e.hp}</span><span><b>Speed</b> ${e.speed} ft</span><span><b>CR</b> ${crLabel(e.cr)}</span></div>
      ${e.attacks.map((a) => `<div class="sb-atk"><b>${esc(a.name)}.</b> ${a.range > 1 ? `Reach/range ${a.range * 5} ft` : 'Melee, 5 ft'}. ${a.bonus >= 0 ? '+' : ''}${a.bonus} to hit. Hit: ${esc(a.damage)}${a.count > 1 ? ` (${a.count} times per turn)` : ''}.</div>`).join('')}
      ${e.text ? `<pre class="lib-text">${esc(e.text)}</pre>` : ''}`;
  } else if (h.kind === 'spell') {
    body = `<div class="muted">${e.level ? `Level ${e.level}` : 'Cantrip'} ${esc(e.school || '')}${e.time ? ` · ${esc(e.time)}` : ''}${e.range ? ` · ${esc(e.range)}` : ''}${e.components ? ` · ${esc(e.components)}` : ''}${e.duration ? ` · ${esc(e.duration)}` : ''}</div><pre class="lib-text">${esc(e.text)}</pre>`;
  } else if (h.kind === 'table') {
    body = `<ol class="lib-rows">${e.rows.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>`;
  } else {
    body = `<pre class="lib-text">${esc(e.text || '')}</pre>`;
  }
  modal(`<h2>${esc(h.name)}</h2><div class="muted" style="margin:-4px 0 8px">${KIND_LABEL[h.kind]} · ${esc(h.pack)}</div>
    <div class="statblock lib-entry">${body}</div>
    <div class="actions">
      ${h.kind === 'monster' && addToEncounter ? '<button type="button" class="btn" data-act="enc">⚔️ Add to encounter</button>' : ''}
      ${h.kind === 'table' ? '<button type="button" class="btn" data-act="roll">🎲 Roll it</button>' : ''}
      <button class="btn primary" value="cancel">Close</button></div>`, {
    onOpen(dlg) {
      dlg.querySelector('[data-act=enc]')?.addEventListener('click', () => {
        addToEncounter(e.name);
        dlg.close();
      });
      dlg.querySelector('[data-act=roll]')?.addEventListener('click', () => send('library:roll', { id: h.packId, table: e.name }));
    },
  });
}

// ---------------------------------------------------------------- importing
async function confirmImport(pack) {
  const c = packCounts(pack);
  const f = await modal(`<h2>Add “${esc(pack.name)}” to your library?</h2>
    <p>Found ${countsText(c) || 'nothing'}.</p>
    <label style="display:block;margin:8px 0">Name<input name="name" maxlength="80" value="${esc(pack.name)}" /></label>
    <label class="check"><input type="checkbox" name="owned" required /> I own this content, or it's free to use (like the SRD or homebrew I'm allowed to share)</label>
    <label class="check"><input type="checkbox" name="shared" /> Let players browse it too</label>
    <p class="muted" style="font-size:12px">It's kept only in this table. Emberhold never shares it with anyone else.</p>
    <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary">Add to library</button></div>`);
  if (!f) return;
  const r = await request('library:add', { pack: { ...pack, name: f.get('name') || pack.name }, owned: !!f.get('owned'), shared: !!f.get('shared') });
  if (r?.error) return toast(r.error, 'error');
  toast(`Added: ${countsText(c)}`, 'good');
  emit('library-added', r.id);
}

async function importFile(file) {
  try {
    if (file.size > 60 * 1024 * 1024) throw new Error(`${file.name} is over 60 MB.`);
    let pack;
    if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
      toast(`Reading ${file.name}… big books take a moment.`);
      const text = await pdfText(file);
      if (text.replace(/\s/g, '').length < 200) throw new Error("That PDF has no text to read (it may be scanned pictures). Try a PDF with selectable text.");
      const title = file.name.replace(/\.pdf$/i, '');
      pack = { name: title, source: 'PDF', monsters: [], spells: [], items: [], tables: [], docs: docsFromText(text, title) };
      // stat blocks inside the book become usable monsters too
      try {
        const found = parsePack(text, title).monsters;
        if (found.length) pack.monsters = found;
      } catch {
        // just text, that's fine
      }
    } else {
      pack = parsePack(await file.text(), file.name);
    }
    await confirmImport(pack);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function importPasted() {
  const f = await modal(`<h2>Paste something to import</h2>
    <p class="muted">Stat blocks (one or many), a random table (“d6” then numbered lines), or any text from your books. Headings like “# Chapter 1” split it into searchable sections.</p>
    <label style="display:block;margin-top:8px">Name<input name="name" maxlength="80" placeholder="My homebrew monsters" /></label>
    <textarea name="text" rows="12" style="width:100%;margin-top:8px;font:12.5px/1.4 ui-monospace,monospace" placeholder="Goblin&#10;Small humanoid (goblinoid), neutral evil&#10;Armor Class 15&#10;Hit Points 7 (2d6)&#10;…"></textarea>
    <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary">Next</button></div>`);
  if (!f) return;
  try {
    const pack = parsePack(String(f.get('text') || ''), String(f.get('name') || ''));
    if (f.get('name')) pack.name = String(f.get('name'));
    await confirmImport(pack);
  } catch (err) {
    toast(err.message, 'error');
  }
}

let pdfjs = null;
/** Pull the text out of a PDF in the browser. Larger type becomes headings, so the book splits into sections. */
export async function pdfText(file) {
  pdfjs ??= await import('/vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  const heights = [];
  for (let n = 1; n <= Math.min(doc.numPages, 1500); n++) {
    const page = await doc.getPage(n);
    const tc = await page.getTextContent();
    const lines = [];
    let line = { text: '', h: 0 };
    for (const it of tc.items) {
      if (!('str' in it)) continue;
      const h = Math.abs(it.transform?.[3] || it.height || 0);
      if (it.str.trim()) heights.push(h);
      line.text += it.str;
      if (it.str.trim()) line.h = Math.max(line.h, h); // blank spacer items carry the next line's size
      if (it.hasEOL) {
        lines.push(line);
        line = { text: '', h: 0 };
      } else if (it.str && !it.str.endsWith(' ')) line.text += ' ';
    }
    if (line.text.trim()) lines.push(line);
    pages.push(lines);
    page.cleanup();
  }
  heights.sort((a, b) => a - b);
  const body = heights[Math.floor(heights.length / 2)] || 10;
  return pages.map((lines) => lines.map((l) => {
    const t = l.text.replace(/\s+/g, ' ').trim();
    return t && l.h >= body * 1.35 && t.length < 70 ? `\n# ${t}` : t;
  }).join('\n')).join('\n');
}

// ---------------------------------------------------------------- players' view (Journal tab)
export function playerLibraryHtml() {
  const packs = (store.library || []).filter((p) => p.shared || store.isGM);
  if (!packs.length) return '';
  return `<section>
    <h3>Library</h3>
    <p class="muted">${packs.map((p) => esc(p.name)).join(', ')}</p>
    <input id="jlib-search" placeholder="Search spells, items, rules…" value="${esc(boxes.jlib.query)}" />
    <div id="jlib-results">${resultsHtml('jlib')}</div>
  </section>`;
}

export function bindPlayerLibrary(panel) {
  if (panel) bindSearch(panel, 'jlib', {});
}
