// Journal tab: handouts you've been given, a notebook the whole party shares, and your own private notes.
import { store, on } from './store.js';
import { send } from './net.js';
import { $, esc, timeAgo } from './util.js';
import { showHandout } from './gmtools.js';
import { playerLibraryHtml, bindPlayerLibrary } from './library.js';

let partyTimer = null;
let mineTimer = null;

export function initJournal() {
  on('state', render);
  on('handouts', renderHandouts);
  on('library', () => {
    const box = $('#journal-library');
    if (!box) return;
    box.innerHTML = playerLibraryHtml();
    bindPlayerLibrary(box);
  });
  on('party-notes', () => {
    const box = $('#party-notes');
    // don't fight someone who is typing here right now
    if (box && document.activeElement !== box) box.value = store.partyNotes;
    const by = $('#party-by');
    if (by) by.textContent = store.partyNotesBy ? `Last edited by ${store.partyNotesBy}` : '';
  });
}

function render() {
  const panel = document.querySelector('[data-panel="journal"]');
  if (!panel) return;
  panel.innerHTML = `<div class="journal">
    <section>
      <h3>Handouts</h3>
      <div id="journal-handouts"></div>
    </section>
    <div id="journal-library">${playerLibraryHtml()}</div>
    <section>
      <h3>Party notes <small id="party-by" class="muted">${store.partyNotesBy ? `Last edited by ${esc(store.partyNotesBy)}` : ''}</small></h3>
      <p class="muted">Everyone at the table can read and edit these: quests, names, clues, loot.</p>
      <textarea id="party-notes" rows="8" placeholder="The innkeeper owes us 20 gold. The cult meets at the old mill on the new moon…">${esc(store.partyNotes)}</textarea>
    </section>
    <section>
      <h3>My notes</h3>
      <p class="muted">Only you can see these.</p>
      <textarea id="my-notes" rows="6" placeholder="Secrets, plans, things my character suspects…">${esc(store.journal)}</textarea>
      <small class="muted" id="my-saved"></small>
    </section>
  </div>`;
  renderHandouts();
  bindPlayerLibrary($('#journal-library'));
  $('#party-notes').addEventListener('input', (e) => {
    store.partyNotes = e.target.value;
    clearTimeout(partyTimer);
    partyTimer = setTimeout(() => send('party:notes', { text: store.partyNotes }), 600);
  });
  $('#my-notes').addEventListener('input', (e) => {
    store.journal = e.target.value;
    clearTimeout(mineTimer);
    $('#my-saved').textContent = 'Saving…';
    mineTimer = setTimeout(() => {
      send('journal:save', { text: store.journal });
      $('#my-saved').textContent = 'Saved';
    }, 600);
  });
}

function renderHandouts() {
  const box = $('#journal-handouts');
  if (!box) return;
  const list = (store.handouts || []).filter((h) => h.shared);
  const name = (pid) => store.players[pid]?.name || 'someone';
  box.innerHTML = list.length
    ? `<div class="list">${list.map((h) => `<button type="button" class="list-item" data-open="${h.id}">
        ${h.img ? `<span class="dot" style="background-image:url('${esc(h.img)}');border-radius:6px"></span>` : '<span class="dot" style="background:#3a3326;border-radius:6px">📜</span>'}
        <div class="grow"><div class="title">${esc(h.title)}</div><div class="sub">${h.to?.length ? `For ${h.to.map((p) => esc(name(p))).join(', ')}` : 'For everyone'}${h.ts ? ` · ${timeAgo(h.ts)}` : ''}</div></div></button>`).join('')}</div>`
    : `<div class="empty">${store.isGM ? 'Handouts you reveal show up here. Write them under Handouts, above.' : 'Letters, maps and clues the GM gives you will show up here.'}</div>`;
  box.onclick = (e) => {
    const b = e.target.closest('[data-open]');
    const h = b && list.find((x) => x.id === b.dataset.open);
    if (h) showHandout(h);
  };
}
