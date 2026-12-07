// The map builder panel (GM only): one-click generators, painting, rooms, walls, doors, objects.
import { store, on, emit, currentScene } from './store.js';
import { send, uploadImage } from './net.js';
import { $, $$, esc, toast, modal } from './util.js';
import { TERRAIN, MIN_SIZE, MAX_SIZE, createMap } from './shared/map.js';
import { GENERATORS, generate } from './shared/generator.js';
import { propIcon, PROP_ART, cellHash } from './textures.js';
import { paintGround } from './mapart.js';
import { parseUVTT, guessGrid } from './shared/uvtt.js';
import { setTool } from './main.js';

const svg = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
const BUILD_TOOLS = [
  { id: 'paint', icon: svg('<path d="M14 4l6 6-8 8H6v-6z" fill="none"/><path d="M4 21c2 0 3-1 3-3"/>'), name: 'Paint', help: 'Drag to paint the ground. Painting over empty space adds walls around it automatically.' },
  { id: 'room', icon: svg('<rect x="4" y="5" width="16" height="14" rx="1" fill="none" stroke-width="2.4"/><path d="M9 19v-4h6v4" fill="none"/>'), name: 'Room', help: 'Drag a rectangle to carve out a room. Walls go up around it automatically.' },
  { id: 'wall', icon: svg('<path d="M3 6h18v12H3zM3 12h18M9 6v6M15 12v6" fill="none"/>'), name: 'Walls', help: 'Drag to draw walls.' },
  { id: 'door', icon: svg('<path d="M6 21V4h12v17M3 21h18" fill="none"/><circle cx="15" cy="13" r="1.2"/>'), name: 'Door', help: 'Click a wall to put a door in it (click again to remove). Anyone can double-click a door to open or close it.' },
  { id: 'fill', icon: svg('<path d="M5 11l7-7 7 7-7 7z" fill="none"/><path d="M20 15c0 2-1 4-2 4s-2-2-2-4l2-3z"/>'), name: 'Fill', help: 'Click to fill an area with the selected ground.' },
  { id: 'prop', icon: svg('<path d="M12 3l6 9h-3l4 6H5l4-6H6z" fill="none"/><path d="M12 18v3"/>'), name: 'Objects', help: 'Pick an object below, then click the map to place it. Shift+click rotates it.' },
  { id: 'scatter', icon: svg('<circle cx="6" cy="7" r="2"/><circle cx="16" cy="5" r="1.6"/><circle cx="12" cy="13" r="2.2"/><circle cx="5" cy="17" r="1.4"/><circle cx="18" cy="16" r="2"/>'), name: 'Scatter', help: 'Drag to sprinkle a natural mix of objects: a whole forest or a messy cellar in one stroke. Ctrl+Z takes the whole stroke back.' },
  { id: 'erase', icon: svg('<path d="M4 16l9-9 6 6-6 6H8z" fill="none"/><path d="M9 11l6 6M13 21h8"/>'), name: 'Erase', help: 'Drag to erase walls, objects and ground.' },
];
const PROP_LABELS = {
  tree: 'Oak tree', pine: 'Pine', bush: 'Bush', rock: 'Rock', boulder: 'Boulder', chest: 'Chest', barrel: 'Barrel', crate: 'Crate',
  table: 'Table', chair: 'Chair', bed: 'Bed', bookshelf: 'Bookshelf', pillar: 'Pillar', statue: 'Statue', torch: 'Torch',
  campfire: 'Campfire', altar: 'Altar', stairs: 'Stairs', rubble: 'Rubble', bones: 'Bones',
};
const PROP_GROUPS = [
  ['Nature', ['tree', 'pine', 'bush', 'rock', 'boulder']],
  ['Furniture', ['table', 'chair', 'bed', 'bookshelf', 'chest', 'barrel', 'crate']],
  ['Dungeon', ['pillar', 'statue', 'altar', 'stairs', 'rubble', 'bones']],
  ['Light', ['torch', 'campfire']],
];
const SCATTER_SETS = [
  ['forest', 'Forest', ['tree', 'pine', 'bush']],
  ['rocks', 'Rocks', ['rock', 'boulder', 'rubble']],
  ['junk', 'Dungeon junk', ['rubble', 'bones', 'barrel']],
  ['tavern', 'Tavern', ['table', 'chair', 'barrel']],
];
const GROUND_ORDER = [3, 4, 6, 9, 1, 8, 10, 2, 5, 11, 7];
const SIZES = { small: [20, 14], medium: [32, 22], large: [46, 32] };

// Little painted previews, made once and kept.
const art = new Map();
function cached(key, make) {
  if (!art.has(key)) {
    try {
      art.set(key, make());
    } catch {
      art.set(key, '');
    }
  }
  return art.get(key);
}
function genThumb(kind) {
  return cached(`gen:${kind}`, () => {
    const map = generate(kind, 22, 14, 4242);
    const ppc = 12;
    const g = paintGround(map, false, ppc);
    const c = document.createElement('canvas');
    c.width = g.canvas.width;
    c.height = g.canvas.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(g.canvas, 0, 0);
    ctx.scale(ppc, ppc);
    for (const p of map.props) {
      ctx.save();
      ctx.translate(p.x + 0.5, p.y + 0.5);
      ctx.rotate(((p.rot || 0) * Math.PI) / 180);
      ctx.scale(p.scale || 1, p.scale || 1);
      PROP_ART[p.type]?.(ctx, Math.floor(cellHash(p.x, p.y) * 1e6), 0);
      ctx.restore();
    }
    return c.toDataURL('image/jpeg', 0.85);
  });
}
function groundThumb(id) {
  return cached(`ground:${id}`, () => {
    const map = createMap(MIN_SIZE, MIN_SIZE, id);
    return paintGround(map, false, 16).canvas.toDataURL('image/jpeg', 0.85);
  });
}
const propThumb = (k) => cached(`prop:${k}`, () => propIcon(k));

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
  const keepScroll = p.scrollTop;
  const usesBrush = ['paint', 'wall', 'erase', 'scatter'].includes(tool.id);
  p.innerHTML = `
    <div>
      <h3>Instant map <button class="close" title="Close builder">✕</button></h3>
      <div class="gen-grid">${Object.entries(GENERATORS).map(([k, g]) => `<button class="gen" data-gen="${k}" title="${g.blurb}"><span class="gen-pic" style="background-image:url(${genThumb(k)})"></span><b>${g.name}</b><small>${g.blurb}</small></button>`).join('')}</div>
      <div class="row" style="margin-top:8px">
        <div class="seg" id="gen-size">${Object.keys(SIZES).map((s) => `<button data-size="${s}" class="${s === genSize ? 'on' : ''}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div>
      </div>
      <p class="muted" style="font-size:12px;margin:6px 0 0">Click again for a new variation. Ctrl+Z brings back the last one.</p>
    </div>
    <div>
      <h3>Tools</h3>
      <div class="tool-grid">${BUILD_TOOLS.map((t) => `<button class="btool ${t.id === tool.id ? 'on' : ''}" data-btool="${t.id}" title="${t.name}"><span class="i">${t.icon}</span>${t.name}</button>`).join('')}</div>
      <div class="tool-help">${tool.help}</div>
    </div>
    ${usesTerrain ? `<div><h3>Ground <span class="pick">${TERRAIN[b.terrain]?.name || ''}</span></h3><div class="ground-grid">${GROUND_ORDER.map((id) => TERRAIN[id]).map((t) => `<button class="ground ${t.id === b.terrain ? 'on' : ''}" data-terrain="${t.id}" title="${t.name}"><span style="background-image:url(${groundThumb(t.id)})"></span><small>${t.name.replace(' floor', '').replace(' planks', '')}</small></button>`).join('')}</div>
      ${tool.id !== 'fill' ? `<label class="check" style="margin-top:10px"><input type="checkbox" id="auto-wall" ${b.autoWall ? 'checked' : ''}/> Add walls around the edges automatically</label>` : ''}</div>` : ''}
    ${tool.id === 'scatter' ? `<div><h3>Scatter mix</h3><div class="scatter-grid">${SCATTER_SETS.map(([k, name, show]) => `<button class="mix ${k === (b.scatterSet || 'forest') ? 'on' : ''}" data-mix="${k}"><span class="mix-pics">${show.map((p) => `<i style="background-image:url(${propThumb(p)})"></i>`).join('')}</span>${name}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><span class="muted" style="flex:none">How thick</span><div class="seg" id="density">${[[0.15, 'Sparse'], [0.3, 'Some'], [0.55, 'Dense']].map(([v, n]) => `<button data-density="${v}" class="${(b.scatterDensity || 0.3) === v ? 'on' : ''}">${n}</button>`).join('')}</div></div></div>` : ''}
    ${usesBrush ? `<div><h3>Brush size</h3><div class="brushes" id="brush">${[1, 2, 3, 5, 8].map((n) => `<button data-brush="${n}" class="${n === b.brush ? 'on' : ''}" title="${n}×${n} squares"><i style="width:${6 + n * 2.6}px;height:${6 + n * 2.6}px"></i><small>${n}×${n}</small></button>`).join('')}</div></div>` : ''}
    ${tool.id === 'prop' ? `<div><h3>Objects <span class="pick">${PROP_LABELS[b.prop] || ''}</span></h3>${PROP_GROUPS.map(([g, list]) => `<div class="prop-group"><div class="prop-cat">${g}</div><div class="prop-grid">${list.map((k) => `<button class="prop-btn ${k === b.prop ? 'on' : ''}" data-prop="${k}" title="${PROP_LABELS[k]}"><span style="background-image:url(${propThumb(k)})"></span><small>${PROP_LABELS[k]}</small></button>`).join('')}</div></div>`).join('')}
      <div class="row" style="margin-top:8px"><span class="muted" style="flex:none">Size</span><div class="seg" id="prop-scale">${[[0.75, 'S'], [1, 'M'], [1.5, 'L'], [2, 'XL']].map(([v, n]) => `<button data-scale="${v}" class="${(b.propScale || 1) === v ? 'on' : ''}">${n}</button>`).join('')}</div></div></div>` : ''}
    <div id="map-info"></div>`;
  renderMapInfo();
  p.scrollTop = keepScroll;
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
    <div class="import-box">
      <label class="btn primary" style="display:block;text-align:center">⬆ Import a map
        <input type="file" id="map-file" accept=".dd2vtt,.uvtt,.df2vtt,.json,image/png,image/jpeg,image/webp,image/gif" hidden /></label>
      <p class="muted">Any map picture, or a Universal VTT file (.dd2vtt, .uvtt) from Dungeondraft, Dungeon Alchemist and other map makers. Walls, doors and lights come in with it.</p>
    </div>
    <div class="list" style="margin-top:8px">
      ${s.map.bg ? `<label class="check"><input type="checkbox" id="walls-drawn" ${s.map.wallsHidden ? '' : 'checked'} /> Draw walls on top of the picture</label>
      <p class="muted" style="font-size:12px;margin:0">Leave this off when the picture already shows its walls. They still block movement and sight, and show up red while you build.</p>
      <label class="btn small" style="display:block;text-align:center;color:var(--text)">Change the picture only
        <input type="file" id="bg-file" accept="image/png,image/jpeg,image/webp,image/gif" hidden /></label>
      <button class="btn small" data-act="bg-clear">Remove the picture</button>` : ''}
      <button class="btn small danger" data-act="clear">Clear the whole map</button>
    </div>`;
  const resize = () => {
    const w = Number($('#map-w').value);
    const h = Number($('#map-h').value);
    if (w !== s.map.w || h !== s.map.h) {
      emit('map:before-replace', { sceneId: s.id, map: s.map });
      send('map:replace', { sceneId: s.id, resize: true, w, h });
    }
  };
  $('#map-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) importMap(s, file);
  });
  $('#walls-drawn')?.addEventListener('change', (e) => send('map:bg', { sceneId: s.id, wallsHidden: !e.target.checked }));
  $('#map-w').addEventListener('change', resize);
  $('#map-h').addEventListener('change', resize);
  $('#bg-file')?.addEventListener('change', async (e) => {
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

// ---------------------------------------------------------------- importing maps made elsewhere
const IMAGE_FILE = /^image\/(png|jpeg|webp|gif)$/;
async function importMap(s, file) {
  try {
    if (IMAGE_FILE.test(file.type)) return await importPicture(s, file);
    toast('Reading the map file…');
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      throw new Error("That file couldn't be read. Emberhold takes pictures (PNG, JPG, WebP) and Universal VTT files (.dd2vtt, .uvtt).");
    }
    const r = parseUVTT(data);
    let bg = null;
    if (r.image) {
      const bytes = Uint8Array.from(atob(r.image), (c) => c.charCodeAt(0));
      const type = bytes[0] === 0x89 ? 'image/png' : bytes[0] === 0xff ? 'image/jpeg' : bytes[0] === 0x52 ? 'image/webp' : 'image/png';
      toast('Uploading the picture…');
      bg = await uploadImage(new Blob([bytes], { type }), store.code);
    }
    emit('map:before-replace', { sceneId: s.id, map: s.map });
    send('map:replace', { sceneId: s.id, map: { ...r.map, bg } });
    if (r.dark) send('fog:config', { sceneId: s.id, light: 'dark' });
    const { walls, doors, lights } = r.stats;
    toast(`Map imported: ${r.map.w}×${r.map.h} squares, ${doors} door${doors === 1 ? '' : 's'}, ${lights} light${lights === 1 ? '' : 's'}${walls ? ', walls set' : ''}.${r.warnings.length ? ` ${r.warnings.join(' ')}` : ''}`, 'good');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function importPicture(s, file) {
  const url = URL.createObjectURL(file);
  const img = await new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("That picture couldn't be opened."));
    i.src = url;
  });
  URL.revokeObjectURL(url);
  const g = guessGrid(img.naturalWidth, img.naturalHeight);
  const f = await modal(`<h2>Fit the grid to your map</h2>
    <p class="muted">Your picture is ${img.naturalWidth}×${img.naturalHeight} pixels. If it has a grid drawn on it, count its squares (or check where you got it). It looks like ${g.w} by ${g.h}.</p>
    <div class="grid2" style="margin-top:10px">
      <label>Squares across<input type="number" name="w" min="${MIN_SIZE}" max="${MAX_SIZE}" value="${g.w}" /></label>
      <label>Squares down<input type="number" name="h" min="${MIN_SIZE}" max="${MAX_SIZE}" value="${g.h}" /></label>
    </div>
    <label class="check" style="margin-top:10px"><input type="checkbox" name="hidden" checked /> The picture already shows its walls (I'll trace them with the Walls tool, invisibly)</label>
    <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary">Use this map</button></div>`, {
    onOpen(dlg) {
      // keep the squares square as you type one side
      const ratio = img.naturalWidth / img.naturalHeight;
      const W = dlg.querySelector('[name=w]');
      const H = dlg.querySelector('[name=h]');
      W.addEventListener('input', () => (H.value = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(Number(W.value) / ratio)))));
      H.addEventListener('input', () => (W.value = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(Number(H.value) * ratio)))));
    },
  });
  if (!f) return;
  toast('Uploading…');
  const bg = await uploadImage(file, store.code);
  const map = createMap(Number(f.get('w')), Number(f.get('h')), 0);
  map.bg = bg;
  if (f.get('hidden')) map.wallsHidden = true;
  emit('map:before-replace', { sceneId: s.id, map: s.map });
  send('map:replace', { sceneId: s.id, map });
  toast('Map ready. Use Walls to trace where people can’t walk or see.', 'good');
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
  else if (btn.dataset.mix) b.scatterSet = btn.dataset.mix;
  else if (btn.dataset.density) b.scatterDensity = Number(btn.dataset.density);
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
