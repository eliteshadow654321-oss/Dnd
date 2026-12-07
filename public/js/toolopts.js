// The little options bar that appears under the toolbar for Draw, Areas, Fog and Zones.
import { store, on, emit, currentScene } from './store.js';
import { send } from './net.js';
import { $, esc } from './util.js';
import { ZONE_THEMES } from './shared/zones.js';

const COLORS = ['#ffd27a', '#e86d6d', '#4fb3d9', '#5fc77a', '#b58cf0', '#ffffff', '#202020'];
const SHAPES = [['circle', 'Circle'], ['cone', 'Cone'], ['line', 'Line'], ['square', 'Cube']];
export const zoneOpts = { shape: 'rect', theme: 'townsfolk', count: 4 };

export function initToolOptions() {
  on('tool', render);
  on('fog', render);
  on('scene-view', render);
  on('state', render);
  $('#tool-options').addEventListener('click', onClick);
  $('#tool-options').addEventListener('change', onChange);
}

function seg(items, current, attr) {
  return `<div class="seg">${items.map(([k, label]) => `<button type="button" data-${attr}="${k}" class="${k === current ? 'on' : ''}">${label}</button>`).join('')}</div>`;
}

function colors() {
  const mine = store.drawColor || store.players[store.playerId]?.color;
  return `<div class="swatches">${COLORS.map((c) => `<button type="button" class="swatch ${c === mine ? 'on' : ''}" data-color="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div>`;
}

function render() {
  const box = $('#tool-options');
  const tool = store.tool;
  const s = currentScene();
  let html = '';
  if (tool === 'draw') {
    html = `<b>Draw</b>${colors()}<span class="muted">Click a drawing to erase it.</span>
      <button class="btn small" data-act="clear-mine">Clear my drawings</button>${store.isGM ? '<button class="btn small danger" data-act="clear-all">Clear all</button>' : ''}`;
  } else if (tool === 'template') {
    html = `<b>Spell area</b>${seg(SHAPES, store.template, 'shape')}${colors()}<span class="muted">Drag from the caster. Click an area to roll saves for everyone in it, or to remove it.</span>
      <button class="btn small" data-act="clear-mine">Clear mine</button>`;
  } else if (tool === 'fog' && store.isGM) {
    const mode = s?.fog?.mode || 'off';
    html = `<b>Fog of war</b>${seg([['off', 'Off'], ['manual', 'Reveal by hand'], ['vision', 'Heroes’ sight']], mode, 'fogmode')}
      ${mode !== 'off' ? `${seg([['1', 'Reveal'], ['0', 'Hide']], store.fogBrush.reveal ? '1' : '0', 'reveal')}
      <label class="mini">Brush <select data-field="size">${[1, 3, 5, 9].map((n) => `<option ${n === store.fogBrush.size ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <button class="btn small" data-act="reveal-all">Reveal all</button><button class="btn small" data-act="reset">Hide all</button>
      <label class="mini"><input type="checkbox" data-field="preview" ${store.fogPreview ? 'checked' : ''}/> See as players</label>` : '<span class="muted">Turn fog on to hide the map from players until they explore it.</span>'}`;
  } else if (tool === 'zone' && store.isGM) {
    html = `<b>Zone</b>${seg([['rect', 'Rectangle'], ['circle', 'Circle'], ['lasso', 'Freehand']], zoneOpts.shape, 'zshape')}
      <label class="mini">People <select data-field="theme">${Object.entries(ZONE_THEMES).map(([k, t]) => `<option value="${k}" ${k === zoneOpts.theme ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select></label>
      <label class="mini">How many <input type="number" data-field="count" min="1" max="12" value="${zoneOpts.count}" style="width:52px"/></label>
      <span class="muted">Drag on the map. NPCs wander inside and talk when a hero speaks to them.</span>`;
  }
  box.hidden = !html;
  box.innerHTML = html;
}

function onClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const s = currentScene();
  if (b.dataset.color) store.drawColor = b.dataset.color;
  else if (b.dataset.shape) store.template = b.dataset.shape;
  else if (b.dataset.zshape) zoneOpts.shape = b.dataset.zshape;
  else if (b.dataset.reveal) store.fogBrush.reveal = b.dataset.reveal === '1';
  else if (b.dataset.fogmode && s) send('fog:config', { sceneId: s.id, mode: b.dataset.fogmode });
  else if (b.dataset.act === 'clear-mine' && s) send('draw:clear', { sceneId: s.id });
  else if (b.dataset.act === 'clear-all' && s) send('draw:clear', { sceneId: s.id, all: true });
  else if (b.dataset.act === 'reveal-all' && s) send('fog:config', { sceneId: s.id, revealAll: true });
  else if (b.dataset.act === 'reset' && s) send('fog:config', { sceneId: s.id, reset: true });
  render();
}

function onChange(e) {
  const f = e.target.dataset.field;
  if (f === 'size') store.fogBrush.size = Number(e.target.value);
  if (f === 'theme') zoneOpts.theme = e.target.value;
  if (f === 'count') zoneOpts.count = Math.max(1, Math.min(12, Number(e.target.value) || 4));
  if (f === 'preview') {
    store.fogPreview = e.target.checked;
    emit('fog-preview');
  }
}
