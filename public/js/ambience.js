// Weather you can see and ambient sound you can hear. Everything is generated
// in the browser (no audio files), so it's light and has no licensing strings.
import { store, on, currentScene } from './store.js';

// ------------------------------------------------------------------ weather (drawn over the map)
const particles = [];
let lastKind = null;
let flash = 0;
let nextBolt = 0;

function spawn(kind, W, H, fresh) {
  const p = { x: Math.random() * W, y: fresh ? Math.random() * H : -10, life: 0 };
  if (kind === 'rain' || kind === 'storm') Object.assign(p, { vx: kind === 'storm' ? -3.5 : -1.2, vy: 14 + Math.random() * 6, len: 12 + Math.random() * 10 });
  else if (kind === 'snow') Object.assign(p, { vx: 0, vy: 0.6 + Math.random() * 0.9, r: 1 + Math.random() * 2.2, sway: Math.random() * 6 });
  else if (kind === 'embers' || kind === 'ash') {
    p.y = fresh ? Math.random() * H : H + 10;
    Object.assign(p, { vx: (Math.random() - 0.5) * 0.6, vy: -(0.5 + Math.random() * 1.2), r: 0.8 + Math.random() * 1.8, sway: Math.random() * 6 });
  } else if (kind === 'fog') Object.assign(p, { x: Math.random() * W, y: Math.random() * H, vx: 0.15 + Math.random() * 0.25, vy: 0, r: 120 + Math.random() * 180 });
  return p;
}

const COUNTS = { rain: 260, storm: 420, snow: 180, embers: 70, ash: 110, fog: 14 };

export function drawWeather(ctx, W, H, t, kind) {
  if (!kind || kind === 'none' || !COUNTS[kind]) {
    particles.length = 0;
    lastKind = null;
    return;
  }
  if (kind !== lastKind) {
    particles.length = 0;
    for (let i = 0; i < COUNTS[kind]; i++) particles.push(spawn(kind, W, H, true));
    lastKind = kind;
  }
  ctx.save();
  if (kind === 'storm' || kind === 'rain') {
    ctx.fillStyle = kind === 'storm' ? 'rgba(10,14,28,0.28)' : 'rgba(20,28,40,0.16)';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(180,200,230,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y > H || p.x < -20) Object.assign(p, spawn(kind, W, H, false));
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.vx * 2, p.y - p.len);
    }
    ctx.stroke();
    if (kind === 'storm') {
      if (t > nextBolt) {
        nextBolt = t + 6000 + Math.random() * 14000;
        if (lastKind && t > 2000) {
          flash = 1;
          thunder();
        }
      }
      if (flash > 0) {
        ctx.fillStyle = `rgba(220,230,255,${flash * 0.45})`;
        ctx.fillRect(0, 0, W, H);
        flash = Math.max(0, flash - 0.04 - Math.random() * 0.05);
      }
    }
  } else if (kind === 'snow') {
    ctx.fillStyle = 'rgba(220,230,255,0.05)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const p of particles) {
      p.y += p.vy;
      p.x += Math.sin(t / 900 + p.sway) * 0.4;
      if (p.y > H) Object.assign(p, spawn(kind, W, H, false));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'embers' || kind === 'ash') {
    for (const p of particles) {
      p.y += p.vy;
      p.x += p.vx + Math.sin(t / 700 + p.sway) * 0.3;
      if (p.y < -10) Object.assign(p, spawn(kind, W, H, false));
      const a = 0.5 + 0.5 * Math.sin(t / 150 + p.sway * 7);
      ctx.fillStyle = kind === 'embers' ? `rgba(255,${140 + Math.round(a * 60)},60,${0.5 + a * 0.4})` : `rgba(160,160,165,${0.35 + a * 0.2})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'fog') {
    for (const p of particles) {
      p.x += p.vx;
      if (p.x - p.r > W) p.x = -p.r;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      g.addColorStop(0, 'rgba(200,205,215,0.16)');
      g.addColorStop(1, 'rgba(200,205,215,0)');
      ctx.fillStyle = g;
      ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ ambient sound
let ac = null;
let master = null;
let current = null; // { kind, stop() }
let enabled = false;
let volume = 0.5;

function noiseBuffer(type) {
  const len = ac.sampleRate * 4;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (type === 'brown') {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else if (type === 'pink') {
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11;
    } else d[i] = w;
  }
  return buf;
}

function loopNoise(type, out, gain, filter) {
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(type);
  src.loop = true;
  const g = ac.createGain();
  g.gain.value = gain;
  let node = src;
  if (filter) {
    const f = ac.createBiquadFilter();
    Object.assign(f, { type: filter.type });
    f.frequency.value = filter.freq;
    if (filter.q) f.Q.value = filter.q;
    node.connect(f);
    node = f;
  }
  node.connect(g);
  g.connect(out);
  src.start();
  return { src, g };
}

// slowly swell a gain up and down (wind gusts, crowd murmur)
function lfo(param, rate, depth) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.frequency.value = rate;
  g.gain.value = depth;
  o.connect(g);
  g.connect(param);
  o.start();
  return o;
}

// random one-shot sounds on a timer (drips, crackles, birds)
function every(minMs, maxMs, fn) {
  let timer;
  const tick = () => {
    fn();
    timer = setTimeout(tick, minMs + Math.random() * (maxMs - minMs));
  };
  timer = setTimeout(tick, Math.random() * maxMs);
  return () => clearTimeout(timer);
}

function blip(out, { freq, to, dur, gain, type = 'sine' }) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  const now = ac.currentTime;
  o.frequency.setValueAtTime(freq, now);
  if (to) o.frequency.exponentialRampToValueAtTime(to, now + dur);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(gain, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g);
  g.connect(out);
  o.start(now);
  o.stop(now + dur + 0.05);
}

function crackle(out, gain = 0.25) {
  const len = Math.floor(ac.sampleRate * 0.03);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 1500 + Math.random() * 2500;
  const g = ac.createGain();
  g.gain.value = gain * (0.3 + Math.random());
  src.connect(f);
  f.connect(g);
  g.connect(out);
  src.start();
}

const SCAPES = {
  dungeon(out) {
    loopNoise('brown', out, 0.35, { type: 'lowpass', freq: 220 });
    const hum = ac.createOscillator();
    hum.frequency.value = 55;
    const hg = ac.createGain();
    hg.gain.value = 0.025;
    hum.connect(hg);
    hg.connect(out);
    hum.start();
    return [every(1800, 6000, () => blip(out, { freq: 1400 + Math.random() * 900, to: 500, dur: 0.18, gain: 0.08 }))];
  },
  cave(out) {
    loopNoise('brown', out, 0.45, { type: 'lowpass', freq: 160 });
    return [every(900, 3500, () => blip(out, { freq: 900 + Math.random() * 1600, to: 300, dur: 0.25, gain: 0.07 }))];
  },
  rain(out) {
    loopNoise('pink', out, 0.5, { type: 'highpass', freq: 600 });
    loopNoise('brown', out, 0.2, { type: 'lowpass', freq: 400 });
    return [every(60, 260, () => crackle(out, 0.05))];
  },
  storm(out) {
    loopNoise('pink', out, 0.65, { type: 'highpass', freq: 400 });
    const wind = loopNoise('brown', out, 0.35, { type: 'bandpass', freq: 500, q: 0.7 });
    lfo(wind.g.gain, 0.08, 0.25);
    return [];
  },
  wind(out) {
    const w = loopNoise('pink', out, 0.4, { type: 'bandpass', freq: 700, q: 0.8 });
    lfo(w.g.gain, 0.07, 0.3);
    const w2 = loopNoise('brown', out, 0.3, { type: 'lowpass', freq: 300 });
    lfo(w2.g.gain, 0.05, 0.2);
    return [];
  },
  forest(out) {
    const w = loopNoise('pink', out, 0.18, { type: 'bandpass', freq: 900, q: 0.6 });
    lfo(w.g.gain, 0.06, 0.12);
    return [
      every(1500, 5000, () => {
        const base = 2200 + Math.random() * 1800;
        const n = 2 + Math.floor(Math.random() * 4);
        for (let k = 0; k < n; k++) setTimeout(() => blip(out, { freq: base, to: base * (1.2 + Math.random() * 0.4), dur: 0.09, gain: 0.05 }), k * 120);
      }),
    ];
  },
  tavern(out) {
    const crowd = loopNoise('pink', out, 0.35, { type: 'bandpass', freq: 450, q: 1.2 });
    lfo(crowd.g.gain, 0.3, 0.12);
    loopNoise('brown', out, 0.15, { type: 'lowpass', freq: 300 });
    return [
      every(2500, 7000, () => blip(out, { freq: 2600 + Math.random() * 1500, dur: 0.35, gain: 0.04, type: 'triangle' })), // clinking mugs
      every(80, 400, () => crackle(out, 0.04)),
    ];
  },
  fire(out) {
    loopNoise('brown', out, 0.45, { type: 'lowpass', freq: 500 });
    return [every(30, 220, () => crackle(out, 0.22))];
  },
  sea(out) {
    const waves = loopNoise('pink', out, 0.45, { type: 'lowpass', freq: 900 });
    lfo(waves.g.gain, 0.11, 0.4);
    loopNoise('brown', out, 0.25, { type: 'lowpass', freq: 200 });
    return [];
  },
};

function stopCurrent() {
  if (!current) return;
  const { bus, timers } = current;
  timers.forEach((stop) => stop());
  const now = ac.currentTime;
  bus.gain.setTargetAtTime(0, now, 0.6);
  setTimeout(() => bus.disconnect(), 3000);
  current = null;
}

function play(kind) {
  if (!enabled || !ac) return;
  if (current?.kind === kind) return;
  stopCurrent();
  if (!kind || kind === 'none' || !SCAPES[kind]) return;
  const bus = ac.createGain();
  bus.gain.value = 0;
  bus.connect(master);
  const timers = SCAPES[kind](bus) || [];
  bus.gain.setTargetAtTime(1, ac.currentTime, 1.2);
  current = { kind, bus, timers };
}

function thunder() {
  if (!enabled || !ac) return;
  const delay = 300 + Math.random() * 1500;
  setTimeout(() => {
    const { src, g } = loopNoise('brown', master, 0, { type: 'lowpass', freq: 160 });
    const now = ac.currentTime;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(2.2, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, now + 3.5);
    src.stop(now + 3.6);
  }, delay);
}

/** Turn sound on or off for this browser. Browsers only allow audio after a click. */
export function setSound(on) {
  enabled = on;
  if (on) {
    ac ??= new (window.AudioContext || window.webkitAudioContext)();
    ac.resume();
    if (!master) {
      master = ac.createGain();
      master.connect(ac.destination);
    }
    master.gain.value = volume;
    sync();
  } else stopCurrent();
}
export const soundOn = () => enabled;
export function setVolume(v) {
  volume = v;
  if (master) master.gain.setTargetAtTime(v, ac.currentTime, 0.1);
}
export const getVolume = () => volume;

function sync() {
  const s = currentScene();
  play(s?.ambience?.sound);
}
on('ambience', sync);
on('scene-view', sync);
on('state', sync);

export const SOUND_LABELS = {
  none: 'Silence', dungeon: 'Dungeon', cave: 'Dripping cave', rain: 'Rain', storm: 'Thunderstorm', wind: 'Howling wind',
  forest: 'Forest', tavern: 'Busy tavern', fire: 'Crackling fire', sea: 'Waves',
};
export const WEATHER_LABELS = { none: 'Clear', rain: 'Rain', storm: 'Storm', snow: 'Snow', fog: 'Fog', embers: 'Embers', ash: 'Falling ash' };
