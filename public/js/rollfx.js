// Dice on the table: every roll anyone makes tumbles across the map and lands on its result.
// Natural 20s glow gold, natural 1s crack red. Purely for show: the server already rolled.
import { esc } from './util.js';

const KEY = 'emberhold.rollfx';
const MAX_CARDS = 3;
const MAX_DICE = 8;

export const rollFxOn = () => localStorage.getItem(KEY) !== 'off';
export function setRollFx(on) {
  localStorage.setItem(KEY, on ? 'on' : 'off');
}

// one outline per die, drawn on a 100×100 box
const SHAPES = {
  4: { body: '50,7 95,88 5,88', lines: '', ty: 66 },
  6: { rect: true, lines: '', ty: 52 },
  8: { body: '50,3 95,50 50,97 5,50', lines: 'M5 50H95', ty: 52 },
  10: { body: '50,3 94,40 50,97 6,40', lines: 'M6 40L50 58L94 40M50 58V97', ty: 46 },
  12: { body: '50,4 95,37 78,93 22,93 5,37', lines: 'M50 22L72 38L64 66H36L28 38Z', ty: 52 },
  20: { body: '50,3 93,27 93,73 50,97 7,73 7,27', lines: 'M50 23L76 68H24ZM50 3V23M93 27L76 68M7 27L24 68M50 97L76 68M50 97L24 68M7 27L50 23L93 27', ty: 55 },
};

function dieSvg(sides, value) {
  const s = SHAPES[sides === 100 ? 10 : sides] || null;
  const body = !s ? '<circle cx="50" cy="50" r="45" class="d-body"/>'
    : s.rect ? '<rect x="8" y="8" width="84" height="84" rx="14" class="d-body"/>'
      : `<polygon points="${s.body}" class="d-body"/>`;
  const fs = String(value).length > 2 ? 26 : sides === 4 ? 30 : 34;
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${body}${s?.lines ? `<path d="${s.lines}" class="d-edge"/>` : ''}
    <text x="50" y="${s?.ty ?? 52}" font-size="${fs}" class="d-num">${value}</text></svg>`;
}

let stage;
function getStage() {
  if (stage?.isConnected) return stage;
  stage = document.createElement('div');
  stage.className = 'roll-stage';
  stage.setAttribute('aria-hidden', 'true');
  (document.querySelector('.stage') || document.body).append(stage);
  return stage;
}

/** Show a chat message that carries a roll (plain rolls and automated attacks). */
export function showRoll(m) {
  if (!rollFxOn() || !m?.roll?.detail?.length) return;
  const r = m.roll;
  const dice = [];
  for (const d of r.detail) {
    if (d.kind !== 'dice') continue;
    for (const x of d.rolls) dice.push({ sides: d.sides, value: x.value, kept: x.kept });
  }
  if (!dice.length) return;
  const attack = 'hit' in m;
  const nat = attack ? r.detail[0].rolls.find((x) => x.kept)?.value : null;
  const crit = attack ? (nat === 20 ? 'success' : nat === 1 ? 'fail' : null) : r.crit;
  const shown = dice.slice(0, MAX_DICE);
  const more = dice.length - shown.length;
  const flat = r.detail.filter((d) => d.kind === 'flat').reduce((a, d) => a + d.sign * d.value, 0);

  const card = document.createElement('div');
  card.className = `roll-card ${crit ? `crit-${crit}` : ''}`;
  card.innerHTML = `
    <div class="rc-who" style="--who:${esc(m.color || '#f3d38c')}"><b>${esc(m.name || '')}</b>${m.label ? ` <span>${esc(m.label)}</span>` : ''}${m.gmOnly ? ' <i>secret</i>' : ''}</div>
    <div class="rc-body"><div class="rc-dice">${shown.map((d, i) => `<span class="tdie d${d.sides} ${d.kept ? '' : 'dropped'}" style="--i:${i};--spin:${(i % 2 ? -1 : 1) * (720 + 360 * Math.floor(Math.random() * 2))}deg">${dieSvg(d.sides, '?')}</span>`).join('')}${more > 0 ? `<span class="rc-more">+${more}</span>` : ''}${flat ? `<span class="rc-flat">${flat > 0 ? '+' : '−'}${Math.abs(flat)}</span>` : ''}</div>
    <div class="rc-total"><span class="rc-eq">=</span><b>${r.total}</b>${attack ? (m.hit ? `<em class="hit">${crit === 'success' ? 'Critical hit' : 'Hit'}${m.dmg ? ` · ${m.dmg.total} damage` : ''}</em>` : `<em class="miss">${crit === 'fail' ? 'Fumble · miss' : 'Miss'}</em>`)
      : crit === 'success' ? '<em class="hit">Natural 20!</em>' : crit === 'fail' ? '<em class="miss">Natural 1</em>' : ''}</div></div>`;
  const st = getStage();
  st.append(card);
  while (st.children.length > MAX_CARDS) st.firstElementChild.remove();

  // the numbers flicker while the dice tumble, then settle on the real result
  const els = [...card.querySelectorAll('.tdie')];
  const quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tumble = quick ? 0 : 750;
  const started = performance.now();
  const flick = setInterval(() => {
    const t = performance.now() - started;
    els.forEach((el, i) => {
      const land = tumble + i * 70;
      const txt = el.querySelector('.d-num');
      if (t < land) txt.textContent = 1 + Math.floor(Math.random() * shown[i].sides);
      else if (!el.classList.contains('landed')) {
        txt.textContent = shown[i].value;
        el.classList.add('landed');
        const max = shown[i].value === shown[i].sides;
        const min = shown[i].value === 1;
        if (shown[i].kept && (max || min)) el.classList.add(max ? 'max' : 'min');
      }
    });
    if (els.every((el) => el.classList.contains('landed'))) {
      clearInterval(flick);
      card.classList.add('settled');
      if (crit) burst(card, crit);
    }
  }, 55);
  clatter(dice.length);
  setTimeout(() => card.classList.add('leaving'), tumble + 2600 + (crit ? 900 : 0));
  setTimeout(() => {
    clearInterval(flick);
    card.remove();
  }, tumble + 3200 + (crit ? 900 : 0));
}

// sparks for a crit, cracks of red for a fumble
function burst(card, crit) {
  const n = crit === 'success' ? 16 : 9;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.className = 'rc-spark';
    const a = (i / n) * Math.PI * 2;
    p.style.setProperty('--dx', `${Math.cos(a) * (70 + Math.random() * 50)}px`);
    p.style.setProperty('--dy', `${Math.sin(a) * (40 + Math.random() * 40)}px`);
    card.append(p);
    setTimeout(() => p.remove(), 1100);
  }
}

// a soft wooden clatter, made on the fly
let ac;
function clatter(count) {
  try {
    ac ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const hits = Math.min(4 + count, 9);
    for (let i = 0; i < hits; i++) {
      const at = ac.currentTime + 0.05 + i * (0.06 + Math.random() * 0.07);
      const len = 0.035;
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * len), ac.sampleRate);
      const ch = buf.getChannelData(0);
      for (let k = 0; k < ch.length; k++) ch[k] = (Math.random() * 2 - 1) * (1 - k / ch.length) ** 3;
      const src = ac.createBufferSource();
      src.buffer = buf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800 + Math.random() * 1600;
      bp.Q.value = 3;
      const g = ac.createGain();
      g.gain.value = 0.22 * (1 - i / hits / 1.5);
      src.connect(bp).connect(g).connect(ac.destination);
      src.start(at);
    }
  } catch {
    /* no sound, no problem */
  }
}
