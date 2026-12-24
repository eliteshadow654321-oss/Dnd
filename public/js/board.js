// The battle map: drawing, camera, and every click/drag on the table.
import { store, emit, on, currentScene, canControl, pickedTokens } from './store.js';
import { send, request } from './net.js';
import { terrainTile, terrainColor, wallTexture, PROP_ART, cellHash } from './textures.js';
import { autoWall, wallAround, idx, inBounds, WALL, PAPER, WALL_KIND, kindForGround, layerOf, settleWalls } from './shared/map.js';
import { visibleCells, viewersOf, litCells, lightsOf, tokenVisible } from './shared/vision.js';
import { drawWeather } from './ambience.js';
import { zoneOpts } from './toolopts.js';
import { paintGround, animateLiquids } from './mapart.js';
import { ZONE_THEMES } from './shared/zones.js';
import { templateGeom, cellsInPolygon, CONE_HALF } from './shared/areas.js';
import { tokenInCells } from './shared/effects.js';

const FEET_PER_CELL = 5;
// which ground types blend into which: higher spills over lower
const BLEND = { 11: 0, 5: 1, 7: 1, 6: 2, 4: 3, 3: 5, 9: 6 };
const images = new Map();
function image(url) {
  if (!url) return null;
  let img = images.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    images.set(url, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

export function createBoard(canvas) {
  const ctx = canvas.getContext('2d');
  const cam = { x: 0, y: 0, z: 56 };
  let dpr = window.devicePixelRatio || 1;
  let W = 0;
  let H = 0;
  const pointer = { sx: 0, sy: 0, wx: 0, wy: 0, inside: false };
  let drag = null; // current gesture
  let spaceDown = false;
  const pings = [];
  const display = new Map(); // token id -> {x,y} for smooth movement
  const undoStack = [];
  let showGrid = true;
  const bubbles = new Map(); // token id -> { text, t0, ms, typing }
  const touches = new Map(); // active touch pointers, for pinch zoom
  let pinch = null;

  // ---------------------------------------------------------------- fog of war state
  const fogCanvas = document.createElement('canvas');
  const fogCtx = fogCanvas.getContext('2d');
  let fogDirty = true;
  let fogKey = '';
  let seen = null; // Uint8Array of cells the party sees right now
  let lit = null;
  let lights = [];
  let pendingExplore = new Set();
  let exploreTimer = null;
  const markFog = () => (fogDirty = true);
  for (const evt of ['tokens', 'map', 'fog', 'state', 'scene-view', 'map-paint', 'fog-preview']) on(evt, markFog);

  /** Players (and a GM previewing) see the fog; the GM normally sees through it. */
  // in solo play you're the GM, but the dungeon should still be a mystery
  const playerView = () => !store.isGM || store.fogPreview || store.ai.solo;
  const fogActive = (s) => s?.fog && s.fog.mode !== 'off';

  function updateFog(s) {
    const key = `${s.id}:${s.map.w}x${s.map.h}`;
    if (!fogDirty && key === fogKey) return;
    fogDirty = false;
    fogKey = key;
    const map = s.map;
    const fog = s.fog;
    lights = lightsOf(map);
    lit = fog?.light === 'dark' ? litCells(map, lights) : null;
    seen = null;
    if (!fogActive(s)) return;
    if (fog.mode === 'vision') {
      seen = visibleCells(map, viewersOf(Object.values(s.tokens)), fog.light, lit);
      // share newly seen squares with the table, so the party keeps one explored map
      if (s.id === store.activeScene) {
        const arr = fog.explored.split('');
        let changed = false;
        for (let i = 0; i < seen.length; i++) {
          if (seen[i] && arr[i] !== '1') {
            arr[i] = '1';
            pendingExplore.add(i);
            changed = true;
          }
        }
        if (changed) {
          fog.explored = arr.join('');
          clearTimeout(exploreTimer);
          exploreTimer = setTimeout(() => {
            send('fog:explore', { sceneId: s.id, cells: [...pendingExplore] });
            pendingExplore = new Set();
          }, 150);
        }
      }
    }
    // paint the mask: one pixel per square, scaled up smoothly for soft edges
    fogCanvas.width = map.w;
    fogCanvas.height = map.h;
    const img = fogCtx.createImageData(map.w, map.h);
    const ex = fog.explored;
    for (let i = 0; i < map.w * map.h; i++) {
      let a;
      if (fog.mode === 'manual') a = ex[i] === '1' ? 0 : 1;
      else if (seen[i]) a = lit && !lit[i] ? 0.22 : 0;
      else a = ex[i] === '1' ? 0.62 : 1;
      img.data[i * 4] = 6;
      img.data[i * 4 + 1] = 7;
      img.data[i * 4 + 2] = 11;
      img.data[i * 4 + 3] = Math.round(a * 255);
    }
    fogCtx.putImageData(img, 0, 0);
  }

  /** Can this viewer see that token right now? (GMs always can, unless previewing.) */
  function tokenShown(s, tk) {
    if (!playerView() || !fogActive(s)) return true;
    if (tk.owner === store.playerId || viewersOf([tk]).length) return true;
    if (s.fog.mode === 'vision') return !!seen && tokenVisible(s.map, seen, tk);
    const size = Math.max(1, Math.round(tk.size || 1));
    for (let oy = 0; oy < size; oy++)
      for (let ox = 0; ox < size; ox++) if (s.fog.explored[(tk.y + oy) * s.map.w + tk.x + ox] === '1') return true;
    return false;
  }

  function drawFog(s, t) {
    if (!fogActive(s)) return;
    const map = s.map;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = playerView() ? 1 : 0.42;
    ctx.drawImage(fogCanvas, 0, 0, map.w, map.h);
    ctx.restore();
  }

  // ---------------------------------------------------------------- camera
  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    W = r.width;
    H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const wheelMode = () => {
    try {
      return JSON.parse(localStorage.getItem('emberhold:wheel')) || 'auto';
    } catch {
      return 'auto';
    }
  };
  const toWorld = (sx, sy) => ({ x: sx / cam.z + cam.x, y: sy / cam.z + cam.y });

  function fit() {
    zoomGoal = null;
    glide = null;
    resize();
    const s = currentScene();
    if (!s || !W) return;
    cam.z = Math.max(14, Math.min(90, Math.min(W / (s.map.w + 2), H / (s.map.h + 2))));
    cam.x = s.map.w / 2 - W / cam.z / 2;
    cam.y = s.map.h / 2 - H / cam.z / 2;
  }

  function centerOn(x, y) {
    glide = null;
    cam.x = x - W / cam.z / 2;
    cam.y = y - H / cam.z / 2;
  }

  const ZMIN = 10;
  const ZMAX = 200;
  // zoom eases toward a target, keeping the point under the cursor still
  let zoomGoal = null; // {z, sx, sy}
  let glide = null; // {vx, vy} camera drift after a quick pan, in world units per ms
  function zoomAt(sx, sy, factor, instant = false) {
    const goal = Math.max(ZMIN, Math.min(ZMAX, (zoomGoal?.z ?? cam.z) * factor));
    glide = null;
    if (instant) {
      zoomGoal = null;
      setZoom(sx, sy, goal);
    } else zoomGoal = { z: goal, sx, sy };
  }
  function setZoom(sx, sy, z) {
    const before = toWorld(sx, sy);
    cam.z = z;
    cam.x = before.x - sx / cam.z;
    cam.y = before.y - sy / cam.z;
  }
  let lastCamTick = 0;
  function stepCamera(t) {
    const dt = Math.min(50, lastCamTick ? t - lastCamTick : 16);
    lastCamTick = t;
    if (zoomGoal) {
      const k = 1 - Math.exp(-dt / 55);
      const z = Math.exp(Math.log(cam.z) + (Math.log(zoomGoal.z) - Math.log(cam.z)) * k);
      if (Math.abs(z - zoomGoal.z) < 0.02) {
        setZoom(zoomGoal.sx, zoomGoal.sy, zoomGoal.z);
        zoomGoal = null;
      } else setZoom(zoomGoal.sx, zoomGoal.sy, z);
    }
    if (glide && !drag) {
      cam.x += glide.vx * dt;
      cam.y += glide.vy * dt;
      const decay = Math.exp(-dt / 140);
      glide.vx *= decay;
      glide.vy *= decay;
      if (Math.hypot(glide.vx, glide.vy) * cam.z < 0.02) glide = null;
    }
    // never lose the map: keep at least a little of it on screen
    const s = currentScene();
    if (s && W && !drag) {
      const margin = Math.min(W, H) * 0.25 / cam.z;
      const vw = W / cam.z;
      const vh = H / cam.z;
      cam.x = Math.max(margin - vw, Math.min(s.map.w - margin, cam.x));
      cam.y = Math.max(margin - vh, Math.min(s.map.h - margin, cam.y));
    }
  }

  // ---------------------------------------------------------------- render
  function frame(t) {
    requestAnimationFrame(frame);
    stepCamera(t);
    const s = currentScene();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!s) return;
    const map = s.map;
    ctx.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, -cam.x * cam.z * dpr, -cam.y * cam.z * dpr);
    const x0 = Math.max(0, Math.floor(cam.x));
    const y0 = Math.max(0, Math.floor(cam.y));
    const x1 = Math.min(map.w - 1, Math.floor(cam.x + W / cam.z));
    const y1 = Math.min(map.h - 1, Math.floor(cam.y + H / cam.z));

    // board edge glow
    ctx.fillStyle = '#05060a';
    ctx.fillRect(-0.15, -0.15, map.w + 0.3, map.h + 0.3);

    const bg = image(map.bg);
    if (bg) ctx.drawImage(bg, 0, 0, map.w, map.h);

    // ground, walls and doors come from a painted picture that's redone only when the map changes
    const ground = groundFor(map, !!bg);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(ground.canvas, 0, 0, map.w, map.h);
    animateLiquids(ctx, ground, t);

    if (showGrid) {
      ctx.save();
      ctx.clip(ground.open); // no grid over solid rock and walls
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      ctx.lineWidth = 1 / cam.z;
      ctx.beginPath();
      for (let x = x0; x <= x1 + 1; x++) {
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y1 + 1);
      }
      for (let y = y0; y <= y1 + 1; y++) {
        ctx.moveTo(x0, y);
        ctx.lineTo(x1 + 1, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // props (ground clutter first, tall things last)
    const order = ['rubble', 'bones', 'stairs', 'bush', 'rock', 'chair', 'table', 'bed', 'chest', 'barrel', 'crate', 'bookshelf', 'altar', 'statue', 'pillar', 'boulder', 'torch', 'campfire', 'pine', 'tree'];
    const props = map.props
      .filter((p) => p.x >= x0 - 3 && p.x <= x1 + 3 && p.y >= y0 - 3 && p.y <= y1 + 3)
      .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
    for (const p of props) {
      ctx.save();
      ctx.translate(p.x + 0.5, p.y + 0.5);
      ctx.rotate(((p.rot || 0) * Math.PI) / 180);
      ctx.scale(p.scale || 1, p.scale || 1);
      PROP_ART[p.type]?.(ctx, Math.floor(cellHash(p.x, p.y) * 1e6), t);
      ctx.restore();
    }

    updateFog(s);
    drawLighting(s, t);
    if (store.targeting) drawRange(s, t);
    drawTokens(s, t);
    drawFog(s, t);
    drawDrawings(s, t);
    drawZones(s, t);
    drawOverlays(map, t);
    drawBubbles(s);

    // gentle vignette for atmosphere
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    drawWeather(ctx, W, H, t, s.ambience?.weather);
  }

  // ---------------------------------------------------------------- painted ground cache
  let groundCache = null;
  function mapSignature(map, hasBg) {
    let h = map.w * 131 + map.h + (hasBg ? 7 : 0) + (map.wallsHidden ? 13 : 0);
    const f = map.floor;
    const w = map.walls;
    const k = map.kinds;
    for (let i = 0; i < f.length; i++) h = (Math.imul(h, 1000003) + f[i] * 16 + w[i] * 4 + (k ? k[i] : 0)) | 0;
    return h;
  }
  function groundFor(map, hasBg) {
    const sig = mapSignature(map, hasBg);
    if (groundCache && groundCache.sig === sig && groundCache.map === map) return groundCache;
    // detail per square: sharp at normal zoom, and the picture stays a sensible size
    const ppc = Math.max(32, Math.min(72, Math.floor(4200 / Math.max(map.w, map.h))));
    const g = paintGround(map, hasBg, ppc);
    groundCache = { ...g, sig, map, w: map.w, h: map.h };
    return groundCache;
  }

  // ---------------------------------------------------------------- night lighting
  const lightCanvas = document.createElement('canvas');
  const lctx = lightCanvas.getContext('2d');
  function drawLighting(s, t) {
    if (s.fog?.light !== 'dark') return;
    const cw = canvas.width;
    const ch = canvas.height;
    if (!cw || !ch) return;
    if (lightCanvas.width !== cw || lightCanvas.height !== ch) {
      lightCanvas.width = cw;
      lightCanvas.height = ch;
    }
    lctx.globalCompositeOperation = 'source-over';
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, cw, ch);
    lctx.fillStyle = 'rgba(8,12,32,0.58)'; // cool moonless blue
    lctx.fillRect(0, 0, cw, ch);
    lctx.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, -cam.x * cam.z * dpr, -cam.y * cam.z * dpr);
    lctx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, strength = 1) => {
      const g = lctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.55, `rgba(0,0,0,${strength * 0.75})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (const l of lights) {
      const flick = l.kind === 'lava' ? 1 : 1 + 0.05 * Math.sin(t / 90 + l.x * 3.1) + 0.03 * Math.sin(t / 47 + l.y);
      hole(l.x + 0.5, l.y + 0.5, (l.r + 1) * flick, l.kind === 'lava' ? 0.7 : 1);
    }
    // heroes carry a little light of their own
    for (const tk of Object.values(s.tokens)) {
      if (!(tk.kind === 'pc' || tk.owner)) continue;
      const size = tk.size || 1;
      hole(tk.x + size / 2, tk.y + size / 2, 2.6 + size / 2, 0.85);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(lightCanvas, 0, 0);
    ctx.restore();
    // warm glow on top of the lit pools
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      if (l.kind === 'lava') continue;
      const flick = 1 + 0.06 * Math.sin(t / 90 + l.x * 3.1) + 0.04 * Math.sin(t / 53 + l.y * 1.7);
      const r = (l.r + 0.5) * flick;
      const g = ctx.createRadialGradient(l.x + 0.5, l.y + 0.5, 0.1, l.x + 0.5, l.y + 0.5, r);
      g.addColorStop(0, 'rgba(255,170,70,0.26)');
      g.addColorStop(0.5, 'rgba(255,130,40,0.09)');
      g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(l.x + 0.5 - r, l.y + 0.5 - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  function edge(x, y, dx, dy, color) {
    const len = 0.38;
    let g;
    if (dx) {
      const sx = dx < 0 ? x : x + 1;
      g = ctx.createLinearGradient(sx, 0, sx - dx * len, 0);
    } else {
      const sy = dy < 0 ? y : y + 1;
      g = ctx.createLinearGradient(0, sy, 0, sy - dy * len);
    }
    g.addColorStop(0, hexA(color, 0.9));
    g.addColorStop(1, hexA(color, 0));
    ctx.fillStyle = g;
    if (dx) ctx.fillRect(dx < 0 ? x : x + 1 - len, y, len, 1);
    else ctx.fillRect(x, dy < 0 ? y : y + 1 - len, 1, len);
  }

  function shade(x, y, dx, dy) {
    const len = 0.35;
    const g = dx
      ? ctx.createLinearGradient(x, 0, x + dx * len, 0)
      : ctx.createLinearGradient(0, y, 0, y + dy * len);
    g.addColorStop(0, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    if (dx) ctx.fillRect(Math.min(x, x + dx * len), y, len, 1);
    else ctx.fillRect(x, Math.min(y, y + dy * len), 1, len);
  }

  function drawDoor(map, x, y, open) {
    const wallAt = (dx, dy) => inBounds(map, x + dx, y + dy) && map.walls[idx(map, x + dx, y + dy)] === WALL.WALL;
    const horizontal = wallAt(-1, 0) || wallAt(1, 0); // the doorway runs left-right
    ctx.save();
    ctx.translate(x + 0.5, y + 0.5);
    if (!horizontal) ctx.rotate(Math.PI / 2);
    // frame
    ctx.fillStyle = '#2e2a26';
    ctx.fillRect(-0.5, -0.12, 0.1, 0.24);
    ctx.fillRect(0.4, -0.12, 0.1, 0.24);
    if (open) {
      ctx.translate(-0.4, 0);
      ctx.rotate(-Math.PI / 2.2);
    }
    ctx.fillStyle = '#7b4f2a';
    ctx.fillRect(open ? 0 : -0.4, -0.08, 0.8, 0.16);
    ctx.fillStyle = '#4f3118';
    for (let k = 1; k < 4; k++) ctx.fillRect((open ? 0 : -0.4) + k * 0.2, -0.08, 0.02, 0.16);
    ctx.fillStyle = '#d4a93a';
    ctx.beginPath();
    ctx.arc(open ? 0.68 : 0.28, 0, 0.035, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRange(s, t) {
    const a = s.tokens[store.targeting.attackerId];
    if (!a) return;
    const size = a.size || 1;
    const r = store.targeting.range;
    ctx.fillStyle = store.targeting.heal ? 'rgba(95,199,122,0.10)' : 'rgba(224,90,74,0.10)';
    ctx.strokeStyle = store.targeting.heal ? 'rgba(95,199,122,0.7)' : 'rgba(240,120,90,0.7)';
    ctx.lineWidth = 2 / cam.z;
    ctx.fillRect(a.x - r, a.y - r, size + 2 * r, size + 2 * r);
    ctx.strokeRect(a.x - r, a.y - r, size + 2 * r, size + 2 * r);
    const pulse = 0.5 + 0.5 * Math.sin(t / 250);
    for (const tk of Object.values(s.tokens)) {
      if (tk.id === a.id && !store.targeting.heal) continue;
      const ts = tk.size || 1;
      const dx = Math.max(0, a.x - (tk.x + ts - 1), tk.x - (a.x + size - 1));
      const dy = Math.max(0, a.y - (tk.y + ts - 1), tk.y - (a.y + size - 1));
      if (Math.max(dx, dy) > r) continue;
      ctx.strokeStyle = store.targeting.heal ? `rgba(95,199,122,${0.5 + pulse * 0.5})` : `rgba(255,90,70,${0.5 + pulse * 0.5})`;
      ctx.lineWidth = 0.07;
      ctx.beginPath();
      ctx.arc(tk.x + ts / 2, tk.y + ts / 2, ts * 0.45 + 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function tokenPos(tk) {
    let d = display.get(tk.id);
    if (!d) {
      d = { x: tk.x, y: tk.y };
      display.set(tk.id, d);
    }
    if (drag?.kind === 'token' && drag.id === tk.id) return d;
    d.x += (tk.x - d.x) * 0.25;
    d.y += (tk.y - d.y) * 0.25;
    if (Math.abs(tk.x - d.x) < 0.001) d.x = tk.x;
    if (Math.abs(tk.y - d.y) < 0.001) d.y = tk.y;
    return d;
  }

  function drawTokens(s, t) {
    const list = Object.values(s.tokens).filter((tk) => tokenShown(s, tk)).sort((a, b) => (b.size || 1) - (a.size || 1));
    const activeTurn = store.initiative.active ? store.initiative.entries[store.initiative.turn]?.tokenId : null;
    for (const tk of list) {
      const p = tokenPos(tk);
      const size = tk.size || 1;
      const r = size * 0.45;
      const cx = p.x + size / 2;
      const cy = p.y + size / 2;
      ctx.save();
      if (tk.hidden) ctx.globalAlpha = 0.45;
      if (tk.kind !== 'pc' && tk.maxHp > 0 && tk.hp <= 0) {
        ctx.globalAlpha = 0.55;
        ctx.filter = 'grayscale(1)';
      }
      if (tk.id === activeTurn) {
        const pulse = 0.5 + 0.5 * Math.sin(t / 300);
        ctx.strokeStyle = `rgba(255,196,90,${0.4 + pulse * 0.5})`;
        ctx.lineWidth = 0.08;
        ctx.beginPath();
        ctx.arc(cx, cy, r + 0.12 + pulse * 0.04, 0, Math.PI * 2);
        ctx.stroke();
      }
      // shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.arc(cx + 0.05, cy + 0.08, r, 0, Math.PI * 2);
      ctx.fill();
      // body
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = tk.color || '#888';
      ctx.fill();
      const img = image(tk.img);
      if (img) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r - 0.05, 0, Math.PI * 2);
        ctx.clip();
        const ar = img.naturalWidth / img.naturalHeight;
        const d = (r - 0.05) * 2;
        const iw = ar >= 1 ? d * ar : d;
        const ih = ar >= 1 ? d : d / ar;
        ctx.drawImage(img, cx - iw / 2, cy - ih / 2, iw, ih);
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = `600 ${0.36 * size}px Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(initials(tk.name), cx, cy + 0.02);
      }
      ctx.lineWidth = 0.06;
      const picked = store.selected === tk.id || store.group.has(tk.id) || boxed.has(tk.id);
      ctx.strokeStyle = picked ? '#ffd27a' : 'rgba(255,255,255,0.85)';
      if (picked && (store.group.size || boxed.size)) ctx.lineWidth = 0.1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      // health bar for things you control (GM sees all)
      if (canControl(tk) && tk.maxHp > 0) {
        const bw = size * 0.8;
        const frac = Math.max(0, Math.min(1, tk.hp / tk.maxHp));
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(cx - bw / 2, p.y + size - 0.1, bw, 0.1);
        ctx.fillStyle = frac > 0.5 ? '#5fc77a' : frac > 0.25 ? '#e0b84a' : '#e05a4a';
        ctx.fillRect(cx - bw / 2, p.y + size - 0.1, bw * frac, 0.1);
      } else if (tk.maxHp > 0 && tk.hp <= tk.maxHp / 2) {
        // everyone can see when something is bloodied
        ctx.fillStyle = tk.hp <= 0 ? '#8a1c1c' : '#c0392b';
        ctx.beginPath();
        ctx.arc(cx + r * 0.7, cy - r * 0.7, 0.09, 0, Math.PI * 2);
        ctx.fill();
      }
      // condition pips
      (tk.conditions || []).slice(0, 6).forEach((c, k) => {
        ctx.fillStyle = conditionColor(c);
        ctx.beginPath();
        ctx.arc(cx - r + 0.1 + k * 0.16, cy - r + 0.05, 0.07, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 0.02;
        ctx.stroke();
      });
      if (tk.hp <= 0 && tk.maxHp > 0) {
        ctx.strokeStyle = 'rgba(160,20,20,0.85)';
        ctx.lineWidth = 0.08;
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.6, cy - r * 0.6);
        ctx.lineTo(cx + r * 0.6, cy + r * 0.6);
        ctx.moveTo(cx + r * 0.6, cy - r * 0.6);
        ctx.lineTo(cx - r * 0.6, cy + r * 0.6);
        ctx.stroke();
      }
      // name label when hovered or selected
      if (store.selected === tk.id || hoverToken === tk.id || cam.z > 70) {
        label(tk.name, cx, p.y + size + 0.22);
      }
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- drawings & spell templates
  function drawDrawings(s, t) {
    const list = [...(s.drawings || [])];
    if (drag?.kind === 'draw' && drag.pts.length > 1) list.push({ kind: 'free', pts: drag.pts, color: drawColor(), width: 0.08, preview: true });
    if (drag?.kind === 'template') list.push({ kind: store.template, a: drag.a, b: drag.b, color: drawColor(), template: true, preview: true });
    for (const d of list) {
      ctx.save();
      if (d.kind === 'free') {
        ctx.strokeStyle = d.color;
        ctx.lineWidth = d.width || 0.08;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowColor = 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = 4;
        ctx.beginPath();
        d.pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();
      } else {
        const g = templateGeom(d, s.map);
        if (g.len < 1) {
          ctx.restore();
          continue;
        }
        const pulse = d.preview ? 0.06 * Math.sin(t / 200) : 0;
        ctx.fillStyle = hexA(d.color, 0.2 + pulse);
        for (const i of g.cells) ctx.fillRect(i % s.map.w, Math.floor(i / s.map.w), 1, 1);
        ctx.strokeStyle = hexA(d.color, 0.95);
        ctx.lineWidth = 0.06;
        ctx.setLineDash(d.preview ? [0.2, 0.12] : []);
        ctx.beginPath();
        if (g.kind === 'circle') ctx.arc(g.a.x, g.a.y, g.len, 0, Math.PI * 2);
        else if (g.kind === 'cone') {
          ctx.moveTo(g.a.x, g.a.y);
          ctx.arc(g.a.x, g.a.y, g.len, g.ang - CONE_HALF, g.ang + CONE_HALF);
          ctx.closePath();
        } else if (g.kind === 'line') {
          const nx = -Math.sin(g.ang) * 0.5;
          const ny = Math.cos(g.ang) * 0.5;
          const ex = g.a.x + Math.cos(g.ang) * g.len;
          const ey = g.a.y + Math.sin(g.ang) * g.len;
          ctx.moveTo(g.a.x + nx, g.a.y + ny);
          ctx.lineTo(ex + nx, ey + ny);
          ctx.lineTo(ex - nx, ey - ny);
          ctx.lineTo(g.a.x - nx, g.a.y - ny);
          ctx.closePath();
        } else if (g.kind === 'square') ctx.rect(g.box.x, g.box.y, g.box.w, g.box.h);
        ctx.stroke();
        if (d.preview) {
          // ring every creature caught in the area
          for (const tk of Object.values(s.tokens)) {
            if (!tokenShown(s, tk) || !tokenInCells(tk, g.cells, s.map)) continue;
            const size = tk.size || 1;
            ctx.strokeStyle = hexA(d.color, 0.9);
            ctx.setLineDash([]);
            ctx.lineWidth = 0.07;
            ctx.beginPath();
            ctx.arc(tk.x + size / 2, tk.y + size / 2, size * 0.45 + 0.1, 0, Math.PI * 2);
            ctx.stroke();
          }
          const caught = Object.values(s.tokens).filter((tk) => tokenShown(s, tk) && tokenInCells(tk, g.cells, s.map)).length;
          const what = { circle: 'radius', cone: 'cone', line: 'line', square: 'cube' }[g.kind];
          label(`${g.len * FEET_PER_CELL} ft ${what}${caught ? ` · ${caught} caught` : ''}`, g.a.x, g.a.y - 0.8, d.color);
        }
      }
      ctx.restore();
    }
  }

  function drawZones(s, t) {
    if (!store.isGM || store.fogPreview) return;
    const list = [...(s.zones || [])];
    if (drag?.kind === 'zone') list.push({ ...drag.shape, color: ZONE_THEMES[zoneOpts.theme].color, name: `${ZONE_THEMES[zoneOpts.theme].label} · ${zoneOpts.count} people`, preview: true });
    for (const z of list) {
      ctx.save();
      ctx.strokeStyle = hexA(z.color, store.tool === 'zone' || z.preview ? 0.95 : 0.45);
      ctx.fillStyle = hexA(z.color, z.preview ? 0.12 : 0.05);
      ctx.lineWidth = 0.06;
      ctx.setLineDash([0.3, 0.18]);
      ctx.lineDashOffset = -t / 400;
      ctx.beginPath();
      let top = null;
      if (z.shape === 'rect') {
        const x = Math.min(z.a.x, z.b.x);
        const y = Math.min(z.a.y, z.b.y);
        ctx.rect(x, y, Math.abs(z.b.x - z.a.x), Math.abs(z.b.y - z.a.y));
        top = { x: x + Math.abs(z.b.x - z.a.x) / 2, y };
      } else if (z.shape === 'circle') {
        const r = Math.hypot(z.b.x - z.a.x, z.b.y - z.a.y);
        ctx.arc(z.a.x, z.a.y, r, 0, Math.PI * 2);
        top = { x: z.a.x, y: z.a.y - r };
      } else if (z.pts?.length) {
        z.pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        if (!z.preview) ctx.closePath();
        const minY = Math.min(...z.pts.map((p) => p.y));
        top = { x: z.pts.reduce((a, p) => a + p.x, 0) / z.pts.length, y: minY };
      }
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (top && (store.tool === 'zone' || z.preview)) label(`${z.preview ? '' : '⌂ '}${z.name}`, top.x, top.y - 0.35, z.color);
    }
  }

  function wrap(text, max = 34) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let line = '';
    for (const w of words) {
      if ((line + ' ' + w).trim().length > max && line) {
        lines.push(line);
        line = w;
      } else line = (line + ' ' + w).trim();
    }
    if (line) lines.push(line);
    if (lines.length > 5) return [...lines.slice(0, 5).slice(0, 4), `${lines[4].slice(0, max - 1)}…`];
    return lines;
  }

  function drawBubbles(s) {
    const now = performance.now();
    for (const [id, b] of bubbles) {
      const tk = s.tokens[id];
      if (!tk || now - b.t0 > b.ms) {
        bubbles.delete(id);
        continue;
      }
      if (!tokenShown(s, tk)) continue;
      const p = tokenPos(tk);
      const size = tk.size || 1;
      const sx = (p.x + size / 2 - cam.x) * cam.z;
      const sy = (p.y - cam.y) * cam.z - 6;
      const fade = Math.min(1, (b.ms - (now - b.t0)) / 400, (now - b.t0) / 150);
      const lines = b.typing ? ['…'] : wrap(b.text);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = Math.max(0, fade);
      ctx.font = `${b.bark ? 'italic ' : ''}500 12.5px Inter, system-ui, sans-serif`;
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 18;
      const h = lines.length * 16 + 10;
      const x = sx - w / 2;
      const y = sy - h - 8;
      ctx.fillStyle = b.speaker ? 'rgba(40,52,74,0.95)' : 'rgba(250,244,230,0.97)';
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 9);
      ctx.moveTo(sx - 6, y + h);
      ctx.lineTo(sx, y + h + 8);
      ctx.lineTo(sx + 6, y + h);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = b.speaker ? '#e8eefc' : '#2a2118';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      lines.forEach((l, k) => ctx.fillText(l, sx, y + 6 + k * 16));
      ctx.restore();
    }
  }

  function drawColor() {
    return store.drawColor || store.players[store.playerId]?.color || '#ffd27a';
  }

  const snapCorner = (p) => ({ x: Math.round(p.x), y: Math.round(p.y) });

  function drawingAt(s, wx, wy) {
    const list = [...(s.drawings || [])].reverse();
    for (const d of list) {
      if (!store.isGM && d.owner !== store.playerId) continue;
      if (d.kind === 'free') {
        if (d.pts.some((p) => Math.hypot(p.x - wx, p.y - wy) < 0.35)) return d;
      } else {
        const g = templateGeom(d, s.map);
        const i = Math.floor(wy) * s.map.w + Math.floor(wx);
        if (g.cells.includes(i)) return d;
      }
    }
    return null;
  }

  function label(text, x, y, color = '#fff') {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = (x - cam.x) * cam.z;
    const sy = (y - cam.y) * cam.z;
    ctx.font = '600 12px Inter, system-ui, sans-serif';
    const w = ctx.measureText(text).width + 12;
    ctx.fillStyle = 'rgba(12,14,20,0.82)';
    ctx.beginPath();
    ctx.roundRect(sx - w / 2, sy - 10, w, 20, 10);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, sx, sy + 0.5);
    ctx.restore();
  }

  function drawOverlays(map, t) {
    // walls that aren't drawn (an imported picture shows them): the GM sees them while building
    if (store.isGM && map.wallsHidden && isBuildTool(store.tool)) {
      ctx.fillStyle = 'rgba(255,80,60,0.32)';
      for (let i = 0; i < map.walls.length; i++) if (map.walls[i] === WALL.WALL) ctx.fillRect(i % map.w, Math.floor(i / map.w), 1, 1);
    }
    // build tool previews
    if (store.isGM && pointer.inside && isBuildTool(store.tool) && !drag?.pan) {
      const cx = Math.floor(pointer.wx);
      const cy = Math.floor(pointer.wy);
      ctx.strokeStyle = 'rgba(255,210,122,0.9)';
      ctx.lineWidth = 2 / cam.z;
      if (store.tool === 'room' && drag?.kind === 'room') {
        const r = rectOf(drag.start, { x: cx, y: cy });
        ctx.fillStyle = 'rgba(255,210,122,0.15)';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeRect(r.x, r.y, r.w, r.h);
        label(`${r.w} × ${r.h}  (${r.w * FEET_PER_CELL} × ${r.h * FEET_PER_CELL} ft)`, r.x + r.w / 2, r.y - 0.4, '#ffd27a');
      } else {
        const b = ['paint', 'erase', 'wall', 'scatter'].includes(store.tool) ? store.build.brush : 1;
        const off = Math.floor((b - 1) / 2);
        ctx.strokeRect(cx - off, cy - off, b, b);
      }
    }
    if (drag?.kind === 'box' || drag?.kind === 'fogrect') {
      const r = boxRect();
      const fog = drag.kind === 'fogrect';
      ctx.fillStyle = fog ? 'rgba(120,190,255,0.22)' : 'rgba(255,210,122,0.14)';
      ctx.strokeStyle = fog ? 'rgba(160,220,255,0.95)' : 'rgba(255,210,122,0.95)';
      ctx.lineWidth = 2 / cam.z;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    }
    if (fogPoly) {
      const tip = snapCorner({ x: pointer.wx, y: pointer.wy });
      ctx.fillStyle = 'rgba(120,190,255,0.22)';
      ctx.strokeStyle = 'rgba(160,220,255,0.95)';
      ctx.lineWidth = 2.5 / cam.z;
      ctx.beginPath();
      fogPoly.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      if (pointer.inside) ctx.lineTo(tip.x, tip.y);
      ctx.fill();
      ctx.stroke();
      fogPoly.forEach((p, k) => {
        ctx.fillStyle = k ? '#d7efff' : '#ffd27a';
        ctx.beginPath();
        ctx.arc(p.x, p.y, (k ? 4 : 7) / cam.z, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    if (store.isGM && store.tool === 'fog' && store.fogBrush.shape !== 'brush' && pointer.inside && !drag) {
      const p = snapCorner({ x: pointer.wx, y: pointer.wy });
      ctx.fillStyle = 'rgba(160,220,255,0.95)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4 / cam.z, 0, Math.PI * 2);
      ctx.fill();
    }
    if (store.isGM && store.tool === 'fog' && store.fogBrush.shape === 'brush' && pointer.inside) {
      const b = store.fogBrush.size;
      const off = Math.floor((b - 1) / 2);
      ctx.strokeStyle = store.fogBrush.reveal ? 'rgba(160,220,255,0.9)' : 'rgba(40,40,60,0.95)';
      ctx.lineWidth = 2 / cam.z;
      ctx.strokeRect(Math.floor(pointer.wx) - off, Math.floor(pointer.wy) - off, b, b);
    }
    // ruler
    if (drag?.kind === 'ruler' || drag?.kind === 'token') {
      const a = drag.kind === 'ruler' ? drag.start : drag.origin;
      const b = drag.kind === 'ruler' ? drag.end : drag.snapped;
      if (a && b && (a.x !== b.x || a.y !== b.y)) {
        const half = drag.kind === 'token' ? drag.size / 2 : 0.5;
        ctx.strokeStyle = 'rgba(255,210,122,0.95)';
        ctx.setLineDash([0.15, 0.1]);
        ctx.lineWidth = 0.06;
        ctx.beginPath();
        ctx.moveTo(a.x + half, a.y + half);
        ctx.lineTo(b.x + half, b.y + half);
        ctx.stroke();
        ctx.setLineDash([]);
        const cells = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        label(`${cells * FEET_PER_CELL} ft`, b.x + half, b.y + half - 0.75, '#ffd27a');
      }
    }
    // pings
    for (let k = pings.length - 1; k >= 0; k--) {
      const p = pings[k];
      const age = (t - (p.t0 ??= t)) / 1600;
      if (age > 1) {
        pings.splice(k, 1);
        continue;
      }
      for (let ring = 0; ring < 3; ring++) {
        const a = Math.max(0, age - ring * 0.15);
        ctx.strokeStyle = hexA(p.color, (1 - a) * 0.9);
        ctx.lineWidth = 0.08;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 0.2 + a * 1.6, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (p.name && age < 0.8) label(p.name, p.x, p.y - 1.2, p.color);
    }
  }

  // ---------------------------------------------------------------- input
  let hoverToken = null;
  let fogPoly = null; // corners clicked so far with the fog shape tool
  let boxed = new Set(); // tokens inside the selection box being dragged
  const picking = () => store.tool === 'select' || store.tool === 'group';
  const boxRect = () => ({ x: Math.min(drag.start.x, drag.end.x), y: Math.min(drag.start.y, drag.end.y), w: Math.abs(drag.end.x - drag.start.x), h: Math.abs(drag.end.y - drag.start.y) });

  function pickGroup(ids) {
    const s = currentScene();
    const keep = [...new Set(ids)].filter((id) => canControl(s?.tokens[id]));
    store.group = new Set(keep.length > 1 ? keep : []);
    const main = keep.includes(store.selected) ? store.selected : keep[0] || null;
    store.selected = main;
    emit('selection', main);
  }
  function togglePick(id) {
    const now = store.group.size ? [...store.group] : store.selected ? [store.selected] : [];
    pickGroup(now.includes(id) ? now.filter((x) => x !== id) : [...now, id]);
  }
  // picking one token anywhere else (a list, a new token) ends the group
  on('selection', (id) => {
    if (store.group.size && !store.group.has(id)) {
      store.group = new Set();
      emit('group');
    }
  });
  on('tokens', () => {
    const s = currentScene();
    if (![...store.group].some((id) => !s?.tokens[id])) return;
    const left = [...store.group].filter((id) => s?.tokens[id]);
    store.group = new Set(left.length > 1 ? left : []);
    if (!store.selected && left[0]) store.selected = left[0];
    emit('selection', store.selected);
  });
  const dropShape = () => (fogPoly = null);
  on('tool', dropShape);
  on('scene-view', dropShape);
  on('fog-shape', dropShape);
  on('fog-finish', finishFogPoly);

  function applyFog(s, cells) {
    if (!s?.fog || !cells.length) return;
    const arr = s.fog.explored.split('');
    for (const i of cells) arr[i] = store.fogBrush.reveal ? '1' : '0';
    s.fog.explored = arr.join('');
    fogDirty = true;
    send('fog:set', { sceneId: s.id, cells, value: store.fogBrush.reveal });
  }
  function finishFogPoly() {
    const s = currentScene();
    const pts = fogPoly;
    fogPoly = null;
    emit('fog-corners', 0);
    if (!s || !pts) return;
    const cells = cellsInPolygon(s.map, pts);
    if (cells.length) applyFog(s, cells);
    else emit('hint', 'Click at least three corners around some squares.');
  }
  function addFogCorner(w) {
    const p = snapCorner(w);
    const first = fogPoly?.[0];
    if (first && fogPoly.length >= 3 && (p.x === first.x && p.y === first.y)) return finishFogPoly();
    const last = fogPoly?.[fogPoly.length - 1];
    if (last && last.x === p.x && last.y === p.y) return;
    (fogPoly ||= []).push(p);
    emit('fog-corners', fogPoly.length);
  }

  // ---- copy, paste, hide and remove for whatever is picked
  let clipboard = [];
  function copyPicked() {
    if (!store.isGM) return;
    const list = pickedTokens();
    if (!list.length) return emit('hint', 'Pick a token first.');
    clipboard = list.map((t) => structuredClone(t));
    emit('toast', { text: `Copied ${list.length === 1 ? list[0].name : `${list.length} tokens`}. Ctrl+V pastes where your mouse is.`, kind: 'good' });
    emit('group');
  }
  function pasteCopied(atPointer = true) {
    const s = currentScene();
    if (!store.isGM || !s || !clipboard.length) return;
    const x0 = Math.min(...clipboard.map((t) => t.x));
    const y0 = Math.min(...clipboard.map((t) => t.y));
    const x1 = Math.max(...clipboard.map((t) => t.x + (t.size || 1)));
    const y1 = Math.max(...clipboard.map((t) => t.y + (t.size || 1)));
    const at = atPointer && pointer.inside ? { x: Math.floor(pointer.wx), y: Math.floor(pointer.wy) } : { x: Math.round(toWorld(W / 2, H / 2).x - (x1 - x0) / 2), y: Math.round(toWorld(W / 2, H / 2).y - (y1 - y0) / 2) };
    const dx = Math.max(0, Math.min(s.map.w - (x1 - x0), at.x)) - x0;
    const dy = Math.max(0, Math.min(s.map.h - (y1 - y0), at.y)) - y0;
    const names = new Set(Object.values(s.tokens).map((t) => t.name));
    for (const t of clipboard) {
      const { id, zoneId, group, persona, talk, effects, concentration, ...rest } = t;
      const stem = t.name.replace(/ \d+$/, '');
      let name = t.name;
      for (let n = 2; names.has(name); n++) name = `${stem} ${n}`;
      names.add(name);
      // a copied townsperson has no personality of their own, so they become a plain creature
      send('token:add', { sceneId: s.id, token: { ...rest, name, kind: t.kind === 'npc' ? 'monster' : t.kind, x: t.x + dx, y: t.y + dy } });
    }
  }
  function hidePicked() {
    const s = currentScene();
    const list = pickedTokens();
    if (!store.isGM || !list.length) return;
    const hidden = list.some((t) => !t.hidden); // a mixed group all hides first
    for (const t of list) send('token:update', { sceneId: s.id, id: t.id, patch: { hidden } });
    emit('toast', { text: `${list.length === 1 ? list[0].name : `${list.length} tokens`} ${hidden ? 'hidden from' : 'shown to'} players` });
  }
  function removePicked() {
    const s = currentScene();
    const list = pickedTokens();
    if (list.length === 1) send('token:remove', { sceneId: s.id, id: list[0].id });
    else if (list.length) emit('remove-group', list.map((t) => t.id));
  }
  function movePicked(dx, dy) {
    const s = currentScene();
    for (const t of pickedTokens()) {
      t.x += dx;
      t.y += dy;
      send('token:update', { sceneId: s.id, id: t.id, patch: { x: t.x, y: t.y } });
    }
  }
  const isBuildTool = (t) => ['paint', 'wall', 'door', 'erase', 'fill', 'room', 'prop', 'scatter'].includes(t);

  function tokenAt(wx, wy) {
    const s = currentScene();
    if (!s) return null;
    const list = Object.values(s.tokens).filter((tk) => tokenShown(s, tk)).sort((a, b) => (a.size || 1) - (b.size || 1));
    for (const tk of list) {
      const size = tk.size || 1;
      const cx = tk.x + size / 2;
      const cy = tk.y + size / 2;
      if ((wx - cx) ** 2 + (wy - cy) ** 2 <= (size * 0.48) ** 2) return tk;
    }
    return null;
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        // second finger: switch to pinch-zoom and two-finger pan
        if (drag?.kind === 'token') {
          const d = display.get(drag.id);
          if (d) Object.assign(d, drag.origin);
          for (const o of drag.others) if (display.get(o.id)) Object.assign(display.get(o.id), o.origin);
          drag = null;
        } else if (drag && !['box', 'fogrect'].includes(drag.kind)) endDrag();
        drag = null;
        boxed = new Set();
        const [p1, p2] = [...touches.values()];
        const r = canvas.getBoundingClientRect();
        const mid = { x: (p1.x + p2.x) / 2 - r.left, y: (p1.y + p2.y) / 2 - r.top };
        pinch = { dist: Math.hypot(p1.x - p2.x, p1.y - p2.y), world: toWorld(mid.x, mid.y), z: cam.z };
        return;
      }
      if (touches.size > 2) return;
    }
    updatePointer(e);
    const w = { x: pointer.wx, y: pointer.wy };
    const cell = { x: Math.floor(w.x), y: Math.floor(w.y) };
    if (e.button === 1 || e.button === 2 || spaceDown) {
      startPan(e, false);
      return;
    }
    if (e.button !== 0) return;
    const s = currentScene();
    if (!s) return;
    const tool = store.tool;
    if (tool === 'ping') {
      const ping = { x: w.x, y: w.y, color: store.players[store.playerId]?.color || '#ffd27a', name: '' };
      pings.push(ping);
      send('ping', { sceneId: s.id, x: w.x, y: w.y, focus: e.shiftKey });
      return;
    }
    if (tool === 'ruler') {
      drag = { kind: 'ruler', start: cell, end: cell };
      return;
    }
    if (tool === 'draw') {
      drag = { kind: 'draw', pts: [{ x: w.x, y: w.y }], at: w };
      return;
    }
    if (tool === 'template') {
      const a = store.template === 'square' ? snapCorner(w) : snapCorner(w);
      drag = { kind: 'template', a, b: { ...a }, at: w };
      return;
    }
    if (tool === 'zone' && store.isGM) {
      const shape = zoneOpts.shape === 'lasso' ? { shape: 'lasso', pts: [{ x: w.x, y: w.y }] } : { shape: zoneOpts.shape, a: { x: Math.round(w.x), y: Math.round(w.y) }, b: { x: Math.round(w.x), y: Math.round(w.y) } };
      drag = { kind: 'zone', shape };
      return;
    }
    if (tool === 'fog' && store.isGM) {
      if (store.fogBrush.shape !== 'brush') {
        if (!s.fog || s.fog.mode === 'off') return emit('hint', 'Turn fog on first, in the bar above the map.');
        // a tap adds its corner when the finger lifts, so two fingers can still zoom
        if (store.fogBrush.shape === 'rect') drag = { kind: 'fogrect', start: snapCorner(w), end: snapCorner(w) };
        else drag = { kind: 'fogcorner' };
        return;
      }
      drag = { kind: 'fog', cells: new Set() };
      paintFog(s, cell);
      return;
    }
    if (store.isGM && isBuildTool(tool)) {
      startBuild(tool, cell, e);
      return;
    }
    // picking a target for an attack
    if (store.targeting) {
      const target = tokenAt(w.x, w.y);
      const tgt = store.targeting;
      store.targeting = null;
      emit('targeting');
      if (target && (target.id !== tgt.attackerId || tgt.heal)) {
        request('attack:make', { attackerId: tgt.attackerId, targetId: target.id, attackIndex: tgt.attackIndex }).then((res) => {
          if (res?.error) emit('toast', { text: res.error, kind: 'error' });
        });
      }
      return;
    }
    // select / move
    const tk = tokenAt(w.x, w.y);
    const several = e.shiftKey || tool === 'group';
    if (tk) {
      const inGroup = store.group.has(tk.id);
      const mine = canControl(tk);
      if (!inGroup && !(several && mine)) select(tk.id);
      if (mine) {
        const size = tk.size || 1;
        drag = {
          kind: 'token', id: tk.id, size, origin: { x: tk.x, y: tk.y }, snapped: { x: tk.x, y: tk.y },
          grab: { x: w.x - tk.x, y: w.y - tk.y }, moved: false, toggle: several, inGroup,
          // shift+drag moves just this one out of the group
          others: inGroup && !e.shiftKey ? pickedTokens().filter((o) => o.id !== tk.id).map((o) => ({ id: o.id, origin: { x: o.x, y: o.y } })) : [],
        };
      }
      return;
    }
    if (several) {
      drag = { kind: 'box', start: { x: w.x, y: w.y }, end: { x: w.x, y: w.y } };
      return;
    }
    startPan(e, true);
  });

  function startPan(e, clickSelect) {
    if (e.button === 1) e.preventDefault(); // no autoscroll circle
    glide = null;
    zoomGoal = null;
    drag = { pan: true, sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, clickSelect, trail: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
  }

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && touches.size >= 2) {
        const [p1, p2] = [...touches.values()];
        const r = canvas.getBoundingClientRect();
        const mid = { x: (p1.x + p2.x) / 2 - r.left, y: (p1.y + p2.y) / 2 - r.top };
        cam.z = Math.max(10, Math.min(200, pinch.z * (Math.hypot(p1.x - p2.x, p1.y - p2.y) / Math.max(1, pinch.dist))));
        cam.x = pinch.world.x - mid.x / cam.z;
        cam.y = pinch.world.y - mid.y / cam.z;
        return;
      }
    }
    updatePointer(e);
    if (!drag) {
      const tk = tokenAt(pointer.wx, pointer.wy);
      hoverToken = tk?.id || null;
      canvas.style.cursor = store.targeting ? (tk ? 'crosshair' : 'not-allowed') : spaceDown ? 'grab' : tk && picking() ? (canControl(tk) ? 'move' : 'pointer') : store.tool === 'select' ? 'grab' : cursorFor(store.tool);
      return;
    }
    if (drag.pan) {
      const dx = e.clientX - drag.sx;
      const dy = e.clientY - drag.sy;
      // a small wobble while clicking is not a pan
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      cam.x = drag.cx - dx / cam.z;
      cam.y = drag.cy - dy / cam.z;
      const now = performance.now();
      drag.trail.push({ x: e.clientX, y: e.clientY, t: now });
      while (drag.trail.length > 2 && now - drag.trail[0].t > 90) drag.trail.shift();
      canvas.style.cursor = 'grabbing';
      return;
    }
    const cell = { x: Math.floor(pointer.wx), y: Math.floor(pointer.wy) };
    if (drag.kind === 'ruler') drag.end = cell;
    else if (drag.kind === 'fogrect') drag.end = snapCorner({ x: pointer.wx, y: pointer.wy });
    else if (drag.kind === 'box') {
      drag.end = { x: pointer.wx, y: pointer.wy };
      const r = boxRect();
      const s = currentScene();
      boxed = new Set(Object.values(s?.tokens || {}).filter((o) => {
        const half = (o.size || 1) / 2;
        return canControl(o) && tokenShown(s, o) && o.x + half >= r.x && o.x + half <= r.x + r.w && o.y + half >= r.y && o.y + half <= r.y + r.h;
      }).map((o) => o.id));
    }
    else if (drag.kind === 'draw') {
      const last = drag.pts[drag.pts.length - 1];
      if (Math.hypot(pointer.wx - last.x, pointer.wy - last.y) > 0.08 && drag.pts.length < 800) drag.pts.push({ x: pointer.wx, y: pointer.wy });
    } else if (drag.kind === 'template') drag.b = { x: pointer.wx, y: pointer.wy };
    else if (drag.kind === 'zone') {
      const z = drag.shape;
      if (z.shape === 'lasso') {
        const last = z.pts[z.pts.length - 1];
        if (Math.hypot(pointer.wx - last.x, pointer.wy - last.y) > 0.3 && z.pts.length < 400) z.pts.push({ x: pointer.wx, y: pointer.wy });
      } else z.b = { x: Math.round(pointer.wx), y: Math.round(pointer.wy) };
    }
    else if (drag.kind === 'fog') paintFog(currentScene(), cell);
    else if (drag.kind === 'token') {
      const d = display.get(drag.id);
      d.x = pointer.wx - drag.grab.x;
      d.y = pointer.wy - drag.grab.y;
      drag.snapped = { x: Math.round(d.x), y: Math.round(d.y) };
      for (const o of drag.others) {
        const od = display.get(o.id);
        if (!od) continue;
        od.x = o.origin.x + d.x - drag.origin.x;
        od.y = o.origin.y + d.y - drag.origin.y;
      }
      drag.moved = true;
    } else if (drag.kind === 'brush') continueBuild(cell);
  });

  const endDrag = () => {
    if (!drag) return;
    const s = currentScene();
    if (drag.kind === 'token' && s?.tokens[drag.id]) {
      const tk = s.tokens[drag.id];
      if (drag.moved && (drag.snapped.x !== tk.x || drag.snapped.y !== tk.y)) {
        tk.x = drag.snapped.x;
        tk.y = drag.snapped.y;
        send('token:update', { sceneId: s.id, id: tk.id, patch: { x: tk.x, y: tk.y } });
        for (const { id, origin } of drag.others) {
          const o = s.tokens[id];
          if (!o) continue;
          o.x = origin.x + drag.snapped.x - drag.origin.x;
          o.y = origin.y + drag.snapped.y - drag.origin.y;
          send('token:update', { sceneId: s.id, id, patch: { x: o.x, y: o.y } });
        }
        emit('tokens');
      } else if (drag.toggle) togglePick(tk.id);
      else if (drag.inGroup) {
        // a plain click on one of the group goes back to just that one
        store.group = new Set();
        store.selected = tk.id;
        emit('selection', tk.id);
      }
    } else if (drag.kind === 'box') {
      if (boxed.size) pickGroup([...(store.group.size ? store.group : store.selected ? [store.selected] : []), ...boxed]);
      else if (Math.hypot(drag.end.x - drag.start.x, drag.end.y - drag.start.y) < 0.2) select(null);
      boxed = new Set();
    } else if (drag.kind === 'fogcorner') addFogCorner({ x: pointer.wx, y: pointer.wy });
    else if (drag.kind === 'fogrect' && s) {
      const r = boxRect();
      const { x, y, w, h } = r;
      if (w && h) applyFog(s, cellsInPolygon(s.map, [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]));
      else emit('hint', 'Drag across the squares to reveal or hide.');
    } else if (drag.kind === 'brush' || drag.kind === 'room') finishBuild();
    else if (drag.kind === 'draw' && s) {
      const len = drag.pts.reduce((sum, p, k) => (k ? sum + Math.hypot(p.x - drag.pts[k - 1].x, p.y - drag.pts[k - 1].y) : 0), 0);
      if (len > 0.3) send('draw:add', { sceneId: s.id, drawing: { kind: 'free', pts: drag.pts, color: drawColor(), width: 0.08 } });
      else removeDrawingAt(s, drag.at);
    } else if (drag.kind === 'template' && s) {
      const g = templateGeom({ kind: store.template, a: drag.a, b: drag.b }, s.map);
      if (g.len >= 1) {
        send('draw:add', { sceneId: s.id, drawing: { kind: store.template, a: drag.a, b: drag.b, color: drawColor(), template: true } });
        emit('hint', 'Click inside the area to roll saves for everyone caught in it, or to remove it.');
      } else {
        // a click on an area opens it: roll saves for everyone inside, or remove it
        const d = drawingAt(s, drag.at.x, drag.at.y);
        if (d?.template) emit('area', d.id);
        else removeDrawingAt(s, drag.at);
      }
    } else if (drag.kind === 'zone' && s) {
      const z = drag.shape;
      const big = z.shape === 'lasso' ? z.pts.length >= 4 : Math.max(Math.abs(z.b.x - z.a.x), Math.abs(z.b.y - z.a.y)) >= 1;
      if (big) {
        request('zone:create', { sceneId: s.id, ...z, theme: zoneOpts.theme, count: zoneOpts.count }).then((res) => {
          if (res?.error) emit('toast', { text: res.error, kind: 'error' });
          else if (res?.ok) emit('toast', { text: `${res.count} ${res.count === 1 ? 'person' : 'people'} now wander that zone.`, kind: 'good' });
        });
      } else emit('hint', 'Drag on the map to mark out the zone.');
    } else if (drag.kind === 'fog' && s && drag.cells.size) {
      send('fog:set', { sceneId: s.id, cells: [...drag.cells], value: store.fogBrush.reveal });
    }
    else if (drag.pan && drag.clickSelect && !drag.moved) select(null);
    else if (drag.pan && drag.moved) {
      // let a quick flick keep the map drifting for a moment
      const a = drag.trail[0];
      const b = drag.trail[drag.trail.length - 1];
      const dt = performance.now() - a.t;
      if (dt > 0 && dt < 120 && performance.now() - b.t < 50) {
        const vx = -(b.x - a.x) / dt / cam.z;
        const vy = -(b.y - a.y) / dt / cam.z;
        if (Math.hypot(vx, vy) * cam.z > 0.35) glide = { vx, vy };
      }
    }
    drag = null;
    canvas.style.cursor = spaceDown ? 'grab' : cursorFor(store.tool);
  };
  const liftFinger = (e) => {
    touches.delete(e.pointerId);
    if (pinch) {
      if (touches.size < 2) pinch = null;
      drag = null;
      return;
    }
    endDrag();
  };
  canvas.addEventListener('pointerup', liftFinger);
  canvas.addEventListener('pointercancel', (e) => {
    if (['fogcorner', 'fogrect', 'box'].includes(drag?.kind)) drag = null;
    boxed = new Set();
    liftFinger(e);
  });

  function removeDrawingAt(s, at) {
    const d = at && drawingAt(s, at.x, at.y);
    if (d) send('draw:remove', { sceneId: s.id, ids: [d.id] });
  }

  function paintFog(s, cell) {
    if (!s?.fog) return;
    const b = store.fogBrush.size;
    const off = Math.floor((b - 1) / 2);
    const arr = s.fog.explored.split('');
    const v = store.fogBrush.reveal ? '1' : '0';
    for (let y = cell.y - off; y < cell.y - off + b; y++)
      for (let x = cell.x - off; x < cell.x - off + b; x++) {
        if (!inBounds(s.map, x, y)) continue;
        const i = idx(s.map, x, y);
        drag.cells.add(i);
        arr[i] = v;
      }
    s.fog.explored = arr.join('');
    fogDirty = true;
  }
  canvas.addEventListener('pointerleave', () => (pointer.inside = false));

  canvas.addEventListener('dblclick', (e) => {
    updatePointer(e);
    if (store.tool === 'fog') {
      if (fogPoly?.length >= 3) finishFogPoly();
      else if (fogPoly?.length === 1) {
        dropShape(); // the second click of closing a shape on its first corner
        emit('fog-corners', 0);
      }
      return;
    }
    const s = currentScene();
    if (!s) return;
    const x = Math.floor(pointer.wx);
    const y = Math.floor(pointer.wy);
    if (!inBounds(s.map, x, y)) return;
    const tk = tokenAt(pointer.wx, pointer.wy);
    if (tk?.kind === 'npc') {
      emit('talk', tk.id);
      return;
    }
    const area = drawingAt(s, pointer.wx, pointer.wy);
    if (area?.template && !tk) {
      emit('area', area.id);
      return;
    }
    const i = idx(s.map, x, y);
    if (s.map.walls[i] === WALL.DOOR || s.map.walls[i] === WALL.DOOR_OPEN) {
      send('door:toggle', { sceneId: s.id, i });
    }
  });

  let padUntil = 0; // a touchpad gesture is going on until then
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;
    const px = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? H : 1; // lines or pages to pixels
    const dx = e.deltaX * px;
    const dy = e.deltaY * px;
    if (e.ctrlKey) {
      // touchpad pinch (or ctrl + wheel)
      zoomAt(sx, sy, Math.exp(-dy * 0.01), true);
      return;
    }
    const mode = wheelMode();
    const now = performance.now();
    const looksLikePad = e.deltaMode === 0 && (dx !== 0 || (Math.abs(dy) < 50 && dy % 1 !== 0) || Math.abs(dy) < 16);
    if (looksLikePad) padUntil = now + 300;
    const pan = mode === 'pan' || (mode === 'auto' && (looksLikePad || now < padUntil));
    if (pan || e.shiftKey) {
      glide = null;
      cam.x += (e.shiftKey && !dx ? dy : dx) / cam.z;
      cam.y += (e.shiftKey && !dx ? 0 : dy) / cam.z;
      return;
    }
    // a mouse wheel: one notch is one even zoom step
    const notches = Math.max(-4, Math.min(4, dy / 100));
    zoomAt(sx, sy, Math.pow(1.2, -notches));
  }, { passive: false });

  function updatePointer(e) {
    const r = canvas.getBoundingClientRect();
    pointer.sx = e.clientX - r.left;
    pointer.sy = e.clientY - r.top;
    const w = toWorld(pointer.sx, pointer.sy);
    pointer.wx = w.x;
    pointer.wy = w.y;
    pointer.inside = true;
  }

  function cursorFor(tool) {
    if (tool === 'select' || tool === 'group') return 'default';
    if (tool === 'ping') return 'cell';
    return 'crosshair';
  }

  window.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.code === 'Space') {
      spaceDown = true;
      canvas.style.cursor = 'grab';
      e.preventDefault();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    if (document.querySelector('dialog[open]') || canvas.offsetParent === null) return;
    if (fogPoly && (e.key === 'Enter' || e.key === 'Escape')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === 'Enter') finishFogPoly();
      else {
        dropShape();
        emit('fog-corners', 0);
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && store.isGM) {
      const k = e.key.toLowerCase();
      // leave normal copying alone when some text is highlighted
      if (k === 'c' && pickedTokens().length && !String(window.getSelection())) {
        e.preventDefault();
        copyPicked();
        return;
      }
      if (k === 'v' && clipboard.length) {
        e.preventDefault();
        pasteCopied();
        return;
      }
    }
    if (e.shiftKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'h' && store.isGM) {
      hidePicked();
      return;
    }
    const s = currentScene();
    const tk = s?.tokens[store.selected];
    if (tk && canControl(tk)) {
      const moves = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      if (moves[e.key]) {
        e.preventDefault();
        movePicked(...moves[e.key]);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        removePicked();
        return;
      }
    }
    const panKeys = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (panKeys[e.key]) {
      e.preventDefault();
      const step = (e.shiftKey ? 0.5 : 0.18) * Math.min(W, H) / cam.z;
      glide = null;
      cam.x += panKeys[e.key][0] * step;
      cam.y += panKeys[e.key][1] * step;
      return;
    }
    if (!e.ctrlKey && !e.metaKey && (e.key === '+' || e.key === '=')) return zoomAt(W / 2, H / 2, 1.25);
    if (!e.ctrlKey && !e.metaKey && (e.key === '-' || e.key === '_')) return zoomAt(W / 2, H / 2, 0.8);
    if (e.key === 'Escape') {
      if (store.targeting) {
        store.targeting = null;
        emit('targeting');
      } else select(null);
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      spaceDown = false;
      if (!drag) canvas.style.cursor = cursorFor(store.tool);
    }
  });
  window.addEventListener('blur', () => (spaceDown = false));

  function select(id) {
    if (store.selected === id && !store.group.size) return;
    store.group = new Set();
    store.selected = id;
    emit('selection', id);
  }

  // ---------------------------------------------------------------- building
  function rectOf(a, b) {
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    return { x, y, w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 };
  }

  function startBuild(tool, cell, e) {
    const s = currentScene();
    const map = s.map;
    if (tool === 'room') {
      drag = { kind: 'room', start: cell };
      return;
    }
    if (tool === 'fill') {
      if (!inBounds(map, cell.x, cell.y)) return;
      const changes = [];
      const target = map.floor[idx(map, cell.x, cell.y)];
      const value = store.build.terrain;
      if (target === value) return;
      const seen = new Set();
      const stack = [idx(map, cell.x, cell.y)];
      while (stack.length && seen.size < 10000) {
        const i = stack.pop();
        if (seen.has(i)) continue;
        seen.add(i);
        if (map.floor[i] !== target || map.walls[i] === WALL.WALL) continue;
        changes.push([i, 'f', value]);
        const x = i % map.w;
        const y = Math.floor(i / map.w);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inBounds(map, x + dx, y + dy)) stack.push(idx(map, x + dx, y + dy));
      }
      commitChanges(changes);
      return;
    }
    if (tool === 'door') {
      if (!inBounds(map, cell.x, cell.y)) return;
      const i = idx(map, cell.x, cell.y);
      const isDoor = map.walls[i] === WALL.DOOR || map.walls[i] === WALL.DOOR_OPEN;
      const changes = [[i, 'w', isDoor ? WALL.WALL : WALL.DOOR]];
      if (!isDoor && (map.floor[i] === 0 || map.floor[i] === PAPER)) changes.push([i, 'f', nearbyFloor(map, cell.x, cell.y)]);
      commitChanges(changes);
      return;
    }
    if (tool === 'prop') {
      if (!inBounds(map, cell.x, cell.y)) return;
      const prop = { type: store.build.prop, x: cell.x, y: cell.y, rot: e.shiftKey ? 90 : 0, scale: store.build.propScale || 1 };
      send('prop:add', { sceneId: s.id, prop });
      undoStack.push({ kind: 'prop-add', sceneId: s.id, at: { x: cell.x, y: cell.y, type: prop.type } });
      return;
    }
    drag = { kind: 'brush', pending: [], stroke: new Map(), removedProps: [], scattered: [], tried: new Set() };
    continueBuild(cell);
  }

  // what goes under a new door: the room's floor before the garden's
  function nearbyFloor(map, x, y) {
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => inBounds(map, x + dx, y + dy)).map(([dx, dy]) => idx(map, x + dx, y + dy))
      .filter((i) => map.floor[i] && map.floor[i] !== PAPER && !map.walls[i]).map((i) => map.floor[i]);
    return near.find((f) => kindForGround(f) === WALL_KIND.BRICK) || near[0] || map.floor[idx(map, x, y)] || 1;
  }

  function continueBuild(cell) {
    const s = currentScene();
    const map = s.map;
    const b = store.build.brush;
    const off = Math.floor((b - 1) / 2);
    const changes = [];
    const blank = map.floor.includes(PAPER) ? PAPER : 0; // rubbing out a page leaves clean page
    for (let y = cell.y - off; y < cell.y - off + b; y++)
      for (let x = cell.x - off; x < cell.x - off + b; x++) {
        if (!inBounds(map, x, y)) continue;
        const i = idx(map, x, y);
        if (store.tool === 'paint') {
          changes.push([i, 'f', store.build.terrain]);
          if (map.walls[i] === WALL.WALL) changes.push([i, 'w', 0]);
        } else if (store.tool === 'wall') {
          changes.push([i, 'k', store.build.wallKind || WALL_KIND.BRICK], [i, 'w', WALL.WALL]);
        } else if (store.tool === 'scatter') {
          scatterAt(s, map, x, y, i);
        } else if (store.tool === 'erase') {
          if (map.walls[i]) changes.push([i, 'w', 0]);
          else if (map.floor[i] !== blank) changes.push([i, 'f', blank]);
          const gone = map.props.filter((p) => Math.floor(p.x) === x && Math.floor(p.y) === y);
          if (gone.length) {
            map.props = map.props.filter((p) => !gone.includes(p));
            drag.removedProps.push(...gone);
            send('prop:remove', { sceneId: s.id, ids: gone.map((p) => p.id) });
          }
        }
      }
    changes.unshift(...settleWalls(map, changes.filter(([i, l, v]) => layerOf(map, l)[i] !== v)));
    applyLocal(changes, drag.stroke);
    drag.pending.push(...changes);
  }

  // Scatter: sprinkle a random mix of objects over the brush, skipping walls, water and taken squares.
  const SCATTER_SETS = {
    forest: ['tree', 'tree', 'pine', 'pine', 'bush', 'bush', 'rock'],
    rocks: ['rock', 'rock', 'boulder', 'rubble'],
    junk: ['rubble', 'rubble', 'bones', 'barrel', 'crate'],
    tavern: ['table', 'chair', 'chair', 'barrel'],
  };
  const NO_SCATTER = new Set([0, 5, 7, 11]);
  function scatterAt(s, map, x, y, i) {
    if (map.walls[i] || NO_SCATTER.has(map.floor[i])) return;
    if (drag.tried.has(i)) return; // each square gets one roll per stroke
    drag.tried.add(i);
    if (map.props.some((p) => Math.floor(p.x) === x && Math.floor(p.y) === y)) return;
    if (Math.random() > (store.build.scatterDensity || 0.3)) return;
    const set = SCATTER_SETS[store.build.scatterSet] || SCATTER_SETS.forest;
    const type = set[Math.floor(Math.random() * set.length)];
    const prop = { type, x, y, rot: type === 'table' || type === 'chair' || type === 'crate' ? Math.floor(Math.random() * 4) * 90 : 0, scale: Math.round((0.8 + Math.random() * 0.45) * 100) / 100 };
    drag.scattered.push(prop);
    send('prop:add', { sceneId: s.id, prop });
  }

  function applyLocal(changes, stroke) {
    const map = currentScene().map;
    const applied = [];
    for (const [i, layer, v] of changes) {
      const arr = layerOf(map, layer);
      if (arr[i] === v) continue;
      const key = `${i}${layer}`;
      if (stroke && !stroke.has(key)) stroke.set(key, [i, layer, arr[i]]);
      arr[i] = v;
      applied.push([i, layer, v]);
    }
    return applied;
  }

  function finishBuild() {
    const s = currentScene();
    const map = s.map;
    if (drag.kind === 'room') {
      const end = { x: Math.floor(pointer.wx), y: Math.floor(pointer.wy) };
      const r = rectOf(drag.start, end);
      const changes = [];
      for (let y = r.y; y < r.y + r.h; y++)
        for (let x = r.x; x < r.x + r.w; x++) {
          if (!inBounds(map, x, y)) continue;
          changes.push([idx(map, x, y), 'f', store.build.terrain]);
          changes.push([idx(map, x, y), 'w', 0]);
        }
      commitChanges(changes, r);
      return;
    }
    const stroke = drag.stroke;
    if (store.build.autoWall && store.tool === 'paint') {
      for (const i of autoWall(map)) {
        stroke.set(`${i}w`, stroke.get(`${i}w`) || [i, 'w', 0]);
        drag.pending.push([i, 'w', WALL.WALL], ...edgeKind(i, stroke));
      }
    }
    if (drag.pending.length) send('map:paint', { sceneId: s.id, changes: dedupe(drag.pending, map) });
    if (stroke.size || drag.removedProps.length) {
      undoStack.push({ kind: 'paint', sceneId: s.id, before: [...stroke.values()], props: drag.removedProps });
    }
    if (drag.scattered?.length) undoStack.push({ kind: 'props-add', sceneId: s.id, list: drag.scattered.map(({ x, y, type }) => ({ x, y, type })) });
  }

  // walls that go up by themselves: the picked kind, or the one that suits the ground being painted
  function edgeKind(i, stroke) {
    const c = [[i, 'k', store.build.edgeKind || kindForGround(store.build.terrain)]];
    applyLocal(c, stroke);
    return c;
  }

  function dedupe(changes, map) {
    const last = new Map();
    for (const c of changes) last.set(`${c[0]}${c[1]}`, c);
    return [...last.values()].map(([i, l]) => [i, l, layerOf(map, l)[i]]);
  }

  function commitChanges(changes, room = null) {
    const s = currentScene();
    const stroke = new Map();
    changes = [...settleWalls(s.map, changes), ...changes];
    applyLocal(changes, stroke);
    const all = [...changes];
    if (room && store.build.autoWall !== false) {
      for (const i of [...wallAround(s.map, room), ...autoWall(s.map)]) {
        if (!stroke.has(`${i}w`)) stroke.set(`${i}w`, [i, 'w', 0]);
        all.push([i, 'w', WALL.WALL], ...edgeKind(i, stroke));
      }
    }
    if (!stroke.size) return;
    send('map:paint', { sceneId: s.id, changes: dedupe(all, s.map) });
    undoStack.push({ kind: 'paint', sceneId: s.id, before: [...stroke.values()], props: [] });
  }

  function undo() {
    if (!store.isGM) return;
    const step = undoStack.pop();
    if (!step) {
      emit('toast', { text: 'Nothing to undo' });
      return;
    }
    const s = store.scenes[step.sceneId];
    if (!s) return;
    if (step.kind === 'paint') {
      for (const [i, layer, v] of step.before) layerOf(s.map, layer)[i] = v;
      send('map:paint', { sceneId: s.id, changes: step.before });
      for (const p of step.props) send('prop:add', { sceneId: s.id, prop: p });
    } else if (step.kind === 'prop-add') {
      const p = [...s.map.props].reverse().find((q) => q.x === step.at.x && q.y === step.at.y && q.type === step.at.type);
      if (p) send('prop:remove', { sceneId: s.id, ids: [p.id] });
    } else if (step.kind === 'props-add') {
      const ids = s.map.props.filter((q) => step.list.some((a) => a.x === q.x && a.y === q.y && a.type === q.type)).map((q) => q.id);
      if (ids.length) send('prop:remove', { sceneId: s.id, ids });
    } else if (step.kind === 'replace') {
      send('map:replace', { sceneId: s.id, map: step.map });
    }
    emit('toast', { text: 'Undone' });
  }

  on('map:before-replace', ({ sceneId, map }) => {
    undoStack.push({ kind: 'replace', sceneId, map: structuredClone(map) });
  });

  requestAnimationFrame(frame);

  return {
    fit,
    centerOn,
    undo,
    copyPicked,
    pasteCopied,
    hidePicked,
    removePicked,
    clearPicked: () => select(null),
    canPaste: () => clipboard.length > 0,
    addPing(p) {
      pings.push(p);
      if (p.focus) centerOn(p.x, p.y);
    },
    toggleGrid() {
      showGrid = !showGrid;
      return showGrid;
    },
    viewCenter() {
      return toWorld(W / 2, H / 2);
    },
    zoom(f) {
      zoomAt(W / 2, H / 2, f);
    },
    setWheelMode(m) {
      localStorage.setItem('emberhold:wheel', JSON.stringify(m));
    },
    forgetToken(id) {
      display.delete(id);
    },
    say(id, text, opts = {}) {
      if (!id) return;
      const ms = opts.typing ? 30000 : Math.min(14000, 3500 + String(text).length * 55);
      // when someone answers, the line they're answering steps aside
      if (!opts.typing && !opts.speaker && !opts.bark) for (const [k, b] of bubbles) if (b.speaker) bubbles.delete(k);
      bubbles.set(id, { text, t0: performance.now(), ms, ...opts });
    },
  };
}

function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const COND_COLORS = {
  blinded: '#555', charmed: '#e07ac2', deafened: '#8a8a8a', frightened: '#9b59b6', grappled: '#b9770e',
  incapacitated: '#7f8c8d', invisible: '#d6eaf8', paralyzed: '#f1c40f', petrified: '#95a5a6', poisoned: '#27ae60',
  prone: '#a0522d', restrained: '#d35400', stunned: '#f39c12', unconscious: '#2c3e50', concentrating: '#3498db', exhausted: '#6e2c00',
};
export function conditionColor(c) {
  return COND_COLORS[c] || '#bbb';
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

