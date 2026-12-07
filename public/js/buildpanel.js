// The map builder panel (GM only): one-click generators, painting, rooms, walls, doors, objects.
import { store, on, emit, currentScene } from './store.js';
import { send, uploadImage } from './net.js';
import { $, $$, esc, toast, modal } from './util.js';
import { TERRAIN, PROPS, MIN_SIZE, MAX_SIZE } from './shared/map.js';
import { GENERATORS } from './shared/generator.js';
import { terrainIcon, propIcon } from './textures.js';
import { setTool } from './main.js';

const BUILD_TOOLS = [
  { id: 'paint', icon: '🖌️', name: 'Paint', help: 'Drag to paint the ground. Painting over empty space adds walls around it automatically.' },
  { id: 'room', icon: '⬛', name: 'Room', help: 'Drag a rectangle to carve out a room. Walls go up around it automatically.' },
  { id: 'wall', icon: '🧱', name: 'Walls', help: 'Drag to draw walls.' },
  { id: 'door', icon: '🚪', name: 'Door', help: 'Click a wall to put a door in it (click again to remove). Anyone can double-click a door to open or close it.' },
  { id: 'fill', icon: '🪣', name: 'Fill', help: 'Click to fill an area with the selected ground.' },
  { id: 'prop', icon: '🌲', name: 'Objects', help: 'Pick an object below, then click the map to place it. Shift+click rotates it.' },
  { id: 'erase', icon: '🧽', name: 'Erase', help: 'Drag to erase walls, objects and ground.' },
];
const PROP_LABELS = {
  tree: 'Oak tree', pine: 'Pine', bush: 'Bush', rock: 'Rock', boulder: 'Boulder', chest: 'Chest', barrel: 'Barrel', crate: 'Crate',
  table: 'Table', chair: 'Chair', bed: 'Bed', bookshelf: 'Bookshelf', pillar: 'Pillar', statue: 'Statue', torch: 'Torch',
  campfire: 'Campfire', altar: 'Altar', stairs: 'Stairs', rubble: 'Rubble', bones: 'Bones',
};
const SIZES = { small: [20, 14], medium: [32, 22], large: [46, 32] };

let open = false;
let genSize = 'medium';

export function initBuildPanel() {
  store.build.autoWall = true;
  on('build-toggle', () => toggle(!open));
  on('tool', (t) => {
    $('#build-toggle').classList.toggle('active', open);
    if (open && !BUILD_TOOLS.some((b) => b.id === t)) toggle(false, true);
  });
  on('scene-view', () => open && render());
  on('map', () => open && renderMapInfo());
}

function toggle(v, fromTool = false) {
  open = v;
  $('#build-panel').hidden = !open;
  $('#build-toggle').classList.toggle('active', open);
  if (open) {
    render();
    if (!BUILD_TOOLS.some((b) => b.id === store.tool)) setTool('paint');
    emit('hint', 'Building mode: players see your changes live. Ctrl+Z undoes.');
  } else if (!fromTool) setTool('select');
}

function render() {
  const p = $('#build-panel');
  const b = store.build;
  const tool = BUILD_TOOLS.find((t) => t.id === store.tool) || BUILD_TOOLS[0];
  const usesTerrain = ['paint', 'room', 'fill'].includes(tool.id);
  const usesBrush = ['paint', 'wall', 'erase'].includes(tool.id);
  p.innerHTML = `
    <div>
      <h3>Instant map <button class="close" title="Close builder">✕</button></h3>
      <div class="gen-grid">${Object.entries(GENERATORS).map(([k, g]) => `<button class="gen" data-gen="${k}"><b>${g.name}</b><small>${g.blurb}</small></button>`).join('')}</div>
      <div class="row" style="margin-top:8px">
        <div class="seg" id="gen-size">${Object.keys(SIZES).map((s) => `<button data-size="${s}" class="${s === genSize ? 'on' : ''}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div>
      </div>
      <p class="muted" style="font-size:12px;margin:6px 0 0">Click again for a new variation. Ctrl+Z brings back the last one.</p>
    </div>
    <div>
      <h3>Tools</h3>
      <div class="tool-grid">${BUILD_TOOLS.map((t) => `<button class="btool ${t.id === tool.id ? 'on' : ''}" data-btool="${t.id}"><span class="i">${t.icon}</span>${t.name}</button>`).join('')}</div>
      <div class="tool-help">${tool.help}</div>
    </div>
    ${usesTerrain ? `<div><h3>Ground</h3><div class="swatches">${TERRAIN.filter((t) => t.id).map((t) => `<button class="swatch ${t.id === b.terrain ? 'on' : ''}" data-terrain="${t.id}" title="${t.name}" style="background-image:url(${terrainIcon(t.id)})"></button>`).join('')}</div>
      ${tool.id !== 'fill' ? `<label class="check" style="margin-top:10px"><input type="checkbox" id="auto-wall" ${b.autoWall ? 'checked' : ''}/> Add walls around the edges automatically</label>` : ''}</div>` : ''}
    ${usesBrush ? `<div><h3>Brush size</h3><div class="seg" id="brush">${[1, 2, 3, 5].map((n) => `<button data-brush="${n}" class="${n === b.brush ? 'on' : ''}">${n}×${n}</button>`).join('')}</div></div>` : ''}
    ${tool.id === 'prop' ? `<div><h3>Objects</h3><div class="prop-grid">${PROPS.map((k) => `<button class="prop-btn ${k === b.prop ? 'on' : ''}" data-prop="${k}" title="${PROP_LABELS[k]}" style="background-image:url(${propIcon(k)})"></button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><span class="muted" style="flex:none">Size</span><div class="seg" id="prop-scale">${[[0.75, 'S'], [1, 'M'], [1.5, 'L'], [2, 'XL']].map(([v, n]) => `<button data-scale="${v}" class="${(b.propScale || 1) === v ? 'on' : ''}">${n}</button>`).join('')}</div></div></div>` : ''}
    <div id="map-info"></div>`;
  renderMapInfo();
  p.onclick = onClick;
  p.querySelector('#auto-wall')?.addEventListener('change', (e) => (store.build.autoWall = e.target.checked));
}

function renderMapInfo() {
  const s = currentScene();
  const box = $('#map-info');
  if (!s || !box) return;
  box.innerHTML = `
    <h3>Map</h3>
    <div class="grid2">
      <label>Width<input type="number" id="map-w" min="${MIN_SIZE}" max="${MAX_SIZE}" value="${s.map.w}" /></label>
      <label>Height<input type="number" id="map-h" min="${MIN_SIZE}" max="${MAX_SIZE}" value="${s.map.h}" /></label>
    </div>
    <div class="list" style="margin-top:8px">
      <label class="btn small" style="display:block;text-align:center;color:var(--text)">${s.map.bg ? 'Change' : 'Use my own'} background image
        <input type="file" id="bg-file" accept="image/png,image/jpeg,image/webp,image/gif" hidden /></label>
      ${s.map.bg ? '<button class="btn small" data-act="bg-clear">Remove background image</button>' : ''}
      <button class="btn small danger" data-act="clear">Clear the whole map</button>
    </div>
    <p class="muted" style="font-size:12px;margin:8px 0 0">Got a map image from somewhere else? Upload it as the background and paint walls and objects on top.</p>`;
  const resize = () => {
    const w = Number($('#map-w').value);
    const h = Number($('#map-h').value);
    if (w !== s.map.w || h !== s.map.h) {
      emit('map:before-replace', { sceneId: s.id, map: s.map });
      send('map:replace', { sceneId: s.id, resize: true, w, h });
    }
  };
  $('#map-w').addEventListener('change', resize);
  $('#map-h').addEventListener('change', resize);
  $('#bg-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      toast('Uploading…');
      const url = await uploadImage(file, store.code);
      send('map:bg', { sceneId: s.id, bg: url });
      // fit the grid to the picture's shape
      const img = new Image();
      img.onload = () => {
        const ratio = img.naturalWidth / img.naturalHeight;
        const w = s.map.w;
        const h = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(w / ratio)));
        if (h !== s.map.h) send('map:replace', { sceneId: s.id, resize: true, w, h });
      };
      img.src = url;
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

async function onClick(e) {
  const btn = e.target.closest('button');
  if (!btn) return;
  const s = currentScene();
  const b = store.build;
  if (btn.classList.contains('close')) return toggle(false);
  if (btn.dataset.gen) {
    emit('map:before-replace', { sceneId: s.id, map: s.map });
    const [w, h] = SIZES[genSize];
    send('map:replace', { sceneId: s.id, generator: btn.dataset.gen, w, h, seed: Math.floor(Math.random() * 1e9) });
    return;
  }
  if (btn.dataset.size) {
    genSize = btn.dataset.size;
    $$('#gen-size button').forEach((x) => x.classList.toggle('on', x === btn));
    return;
  }
  if (btn.dataset.btool) {
    setTool(btn.dataset.btool);
    render();
    return;
  }
  if (btn.dataset.terrain) b.terrain = Number(btn.dataset.terrain);
  else if (btn.dataset.brush) b.brush = Number(btn.dataset.brush);
  else if (btn.dataset.prop) b.prop = btn.dataset.prop;
  else if (btn.dataset.scale) b.propScale = Number(btn.dataset.scale);
  else if (btn.dataset.act === 'bg-clear') return send('map:bg', { sceneId: s.id, bg: null });
  else if (btn.dataset.act === 'clear') {
    const f = await modal(`<h2>Clear the map?</h2><p class="muted">Everything on “${esc(s.name)}” except tokens will be wiped. You can press Ctrl+Z right after to bring it back.</p>
      <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn danger">Clear it</button></div>`);
    if (f) {
      emit('map:before-replace', { sceneId: s.id, map: s.map });
      send('map:replace', { sceneId: s.id, clear: true, fill: 3 });
    }
    return;
  } else return;
  render();
}
