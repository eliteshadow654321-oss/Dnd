// The Character tab: your sheet and inventory, right beside the map.
import { store, on, currentScene, canControl } from './store.js';
import { $, esc } from './util.js';
import { mountSheet } from './charsheet.js';
import { newCharacter, showTab, currentView } from './sidebar.js';

let pick = null; // whose sheet is showing
let shown = null; // { key, names, stop }
let tab = 'items';

const people = () => {
  const list = Object.values(currentScene()?.tokens || {}).filter((t) => canControl(t) && (!store.isGM || t.kind === 'pc' || t.sheet || t.owner === store.playerId));
  return list.sort((a, b) => (b.kind === 'pc') - (a.kind === 'pc'));
};

function putAway() {
  shown?.stop?.();
  shown = null;
}

function render() {
  const panel = $('[data-panel=character]');
  if (currentView() !== 'character') return putAway();
  const list = people();
  const who = list.find((t) => t.id === pick) || list[0];
  const names = JSON.stringify(list.map((t) => [t.id, t.name]));
  const key = who ? `${store.viewScene}:${who.id}` : 'none';
  if (shown?.key === key && shown.names === names) return;
  putAway();
  if (!who) {
    panel.innerHTML = `<div class="empty">${store.isGM ? 'No characters on this map yet. When your players bring theirs in, you can open them here and hand out loot.' : 'You don’t have a character on this map yet.'}</div>
      <button type="button" class="btn primary" data-go="new">Create a character</button><button type="button" class="btn" data-go="saved">Use one I already made</button>`;
    shown = { key, names };
    return;
  }
  pick = who.id;
  panel.innerHTML = `${list.length > 1 ? `<label class="cs-pick">Showing<select aria-label="Whose sheet">${list.map((t) => `<option value="${esc(t.id)}" ${t.id === who.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>` : ''}<form class="cs-form"></form>`;
  shown = { key, names, stop: mountSheet(panel.querySelector('form'), store.viewScene, who, { docked: true, tab, onTab: (t) => (tab = t) }) };
}

export function initCharPanel() {
  const panel = $('[data-panel=character]');
  panel.addEventListener('submit', (e) => e.preventDefault());
  panel.addEventListener('change', (e) => {
    if (!e.target.closest('.cs-pick')) return;
    pick = e.target.value;
    render();
  });
  panel.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]')?.dataset.go;
    if (go === 'new') newCharacter();
    if (go === 'saved') showTab('party');
  });
  on('selection', () => {
    const t = currentScene()?.tokens[store.selected];
    if (t && canControl(t) && t.kind === 'pc') pick = t.id;
    render();
  });
  for (const evt of ['side-view', 'tokens', 'scene-view', 'state']) on(evt, render);
}
