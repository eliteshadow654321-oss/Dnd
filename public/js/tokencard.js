// Combat tab: the selected token's HP, AC, attacks, spells, conditions and quick actions.
import { store, on, currentScene, canControl, emit } from './store.js';
import { send } from './net.js';
import { $, esc, initials, modal } from './util.js';
import { conditionColor } from './board.js';
import { tokenForm, myTurn, showTab } from './sidebar.js';
import { spellByName, castDice } from './shared/spells.js';
import { ABILITIES, SKILLS, cleanSheet, derive } from './shared/sheet.js';
import { hitDiceLeft } from './shared/play.js';
import { attacksOf } from './shared/combat.js';
import { openSheet } from './charsheet.js';
import { request } from './net.js';
import { toast } from './util.js';

const CONDITIONS = [
  'blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible', 'paralyzed',
  'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious', 'concentrating', 'exhausted',
];

let showAll = false;
let lastMine = null; // the hero you last picked does the talking

export function initTokenCard() {
  on('selection', () => {
    const sel = currentScene()?.tokens[store.selected];
    if (sel && sel.owner === store.playerId) lastMine = sel.id;
    showAll = false;
    render();
    // picking a token brings its combat controls up, unless you're in the middle of typing
    const typing = document.activeElement?.closest?.('input, textarea, select');
    if (sel && !typing) showTab('combat');
  });
  on('tokens', render);
  on('scene-view', render);
  on('players', render);
  on('initiative', render);
  on('targeting', render);
}

// ------------------------------------------------------------------ the combat tab
let tab = 'actions'; // actions | spells | checks | features
let adv = ''; // '' | 'adv' | 'dis'
let spellLv = 'all';
let openInfo = null; // which basic action's rules are showing
const econ = new Map(); // tokenId -> { key, action, bonus, reaction } for the current turn

const BASIC = [
  ['Dash', 'Move again, up to your speed, this turn.'],
  ['Disengage', 'Your movement doesn’t provoke opportunity attacks for the rest of the turn.'],
  ['Dodge', 'Until your next turn, attacks against you have disadvantage and you have advantage on Dex saves.'],
  ['Help', 'Pick an ally: their next ability check, or attack against a foe next to you, has advantage.'],
  ['Hide', 'Make a Stealth check to slip out of sight.', 'stealth'],
  ['Ready', 'Choose a trigger and an action. When it happens, use your reaction to do it.'],
  ['Search', 'Look around carefully: a Perception check.', 'perception'],
  ['Use an Object', 'Drink a potion, pull a lever, light a torch.'],
  ['Grapple / Shove', 'An Athletics check to grab a creature or knock it prone or away.', 'athletics'],
];

const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
const sgn = (n) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
const exprMod = (n) => (n ? (n > 0 ? `+${n}` : `${n}`) : '');
const d20 = () => (adv === 'adv' ? '2d20kh1' : adv === 'dis' ? '2d20kl1' : '1d20');
const advTag = () => (adv === 'adv' ? ' (adv.)' : adv === 'dis' ? ' (disadv.)' : '');
const slotOf = (time = '') => (/bonus/i.test(time) ? 'bonus' : /reaction/i.test(time) ? 'reaction' : /^1 action/i.test(time) ? 'action' : 'other');
const doubled = (expr) => String(expr).replace(/(\d*)d(\d+)/g, (_, n, sd) => `${2 * Number(n || 1)}d${sd}`);

function turnKey(t) {
  const init = store.initiative;
  return init.active && init.entries[init.turn]?.tokenId === t.id ? `${init.round}:${init.turn}` : null;
}
function econOf(t) {
  const key = turnKey(t);
  let e = econ.get(t.id);
  if (!e || (key && e.key !== key)) {
    e = { key, action: false, bonus: false, reaction: false };
    econ.set(t.id, e);
  }
  return e;
}
function spend(t, kind) {
  if (!kind || !turnKey(t)) return;
  const e = econOf(t);
  if (!e[kind]) {
    e[kind] = true;
    render();
  }
}

// lines like "Second Wind: bonus action, heal 1d10 + 3 once per short rest."
function featuresOf(sheet) {
  return String(sheet?.features || '').split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
    const m = /^([^:]{2,40}):\s*(.+)$/.exec(line);
    const name = m ? m[1] : line.split(/[.(]/)[0].slice(0, 40);
    const text = m ? m[2] : line;
    const dice = /\b(\d+d\d+(?:\s*[+-]\s*\d+(?!\s*d))?)/i.exec(text)?.[1]?.replace(/\s+/g, '');
    return { name, text: m ? text : line.length > name.length ? line : '', dice, slot: /bonus action/i.test(line) ? 'bonus' : /\breaction\b/i.test(line) ? 'reaction' : /\baction\b/i.test(line) && !/action surge/i.test(name) ? 'action' : 'other' };
  });
}

function spellsOf(t) {
  const sh = t.sheet;
  if (!sh?.spellList?.length) return [];
  const d = derive(cleanSheet(sh));
  const smod = sh.spellAbility ? d.mods[sh.spellAbility] : 0;
  return sh.spellList.map((n) => spellByName(n)).filter(Boolean).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)).map((sp) => {
    const save = /\b(Str|Dex|Con|Int|Wis|Cha) save\b/.exec(sp.text)?.[1];
    return {
      sp, slot: slotOf(sp.time),
      hit: sp.roll?.attack && d.spellAttack !== null ? d.spellAttack : null,
      dc: save && d.spellDC ? `${save.toUpperCase()} ${d.spellDC}` : null,
      dice: castDice(sp, sh.level, smod),
      heal: !!sp.roll?.heal,
    };
  });
}

function render() {
  const card = $('#token-card');
  const s = currentScene();
  const t = s?.tokens[store.selected];
  if (!t) return renderEmpty(card, s);
  const mine = canControl(t);
  const init = store.initiative;
  const isTurn = mine && !!turnKey(t);
  const owner = store.players[t.owner];
  const sheet = t.sheet ? cleanSheet(t.sheet) : null;
  const d = sheet ? derive(sheet) : null;
  const portrait = t.img
    ? `<div class="tc-portrait" style="background-image:url('${esc(t.img)}');background-color:${t.color}"></div>`
    : `<div class="tc-portrait" style="background:${t.color}">${esc(initials(t.name))}</div>`;
  const who = sheet && (sheet.cls || sheet.race) ? `${[sheet.race, sheet.cls].filter(Boolean).map(esc).join(' ')} · level ${sheet.level}`
    : owner ? `Played by ${esc(owner.name)}` : t.kind === 'pc' ? 'Player character' : t.kind === 'npc' ? 'NPC' : 'Creature';
  const head = `<div class="tc-head">${portrait}
      <div style="flex:1;min-width:0"><div class="tc-name">${esc(t.name)}</div>
      <div class="tc-sub">${who}${t.hidden ? ' · hidden from players' : ''}</div></div>
      <button class="btn small ghost" data-act="close" title="Deselect">✕</button></div>`;
  if (!mine) {
    card.innerHTML = `${head}${conditionsHtml(t, false)}${effectsHtml(t, false)}
      ${t.kind === 'npc' ? npcHtml(t) : ''}
      ${t.sheet ? '<div class="tc-actions"><button class="btn small" data-act="sheet">📋 View sheet</button></div>' : ''}`;
    card.onclick = (e) => onClick(e, s, t);
    return;
  }

  const frac = t.maxHp > 0 ? Math.max(0, Math.min(1, t.hp / t.maxHp)) : 1;
  const barColor = frac > 0.5 ? 'var(--good)' : frac > 0.25 ? '#e0b84a' : 'var(--danger)';
  const initMod = t.initMod ?? (d ? d.mods.dex : 0);
  const vitals = `<div class="cv-vitals">
      <div class="cv-med cv-ac" title="Armor Class"><small>Armor</small><b>${t.ac}</b><small>class</small></div>
      <button class="cv-med" data-act="init" title="Roll initiative"><small>Initiative</small><b>${sgn(initMod)}</b><small>roll</small></button>
      <div class="cv-med" title="Walking speed"><small>Speed</small><b>${t.speed ?? 30}</b><small>ft</small></div>
      ${d ? `<div class="cv-med" title="Proficiency bonus"><small>Prof.</small><b>${sgn(d.prof)}</b><small>bonus</small></div>` : ''}
      <div class="cv-hp">
        <div class="cv-hp-top"><small>Hit points</small>${t.tempHp ? `<span class="cv-temp" title="Temporary hit points">+${t.tempHp} temp</span>` : ''}</div>
        <div class="cv-hp-num"><b>${t.hp}</b><span>/ ${t.maxHp}</span></div>
        <div class="hp-bar"><i style="width:${frac * 100}%;background:${barColor}"></i></div>
        <div class="hp-adjust"><button class="btn small" data-act="heal" title="Heal by the amount">Heal</button><input type="number" id="hp-amt" placeholder="0" min="0" aria-label="Amount" /><button class="btn small danger" data-act="dmg" title="Take this much damage">Hurt</button></div>
      </div></div>`;

  const death = sheet && t.hp <= 0 ? (() => {
    const pips = (n, cls) => Array.from({ length: 3 }, (_, i) => `<i class="dpip ${cls} ${i < n ? 'on' : ''}"></i>`).join('');
    const { s: ok, f: bad } = sheet.death;
    return `<div class="cv-death"><b>Death saves</b><span>${pips(ok, 'pass')}</span><span>${pips(bad, 'fail')}</span>${bad < 3 && ok < 3 ? '<button class="btn small primary" data-act="deathsave">🎲 Roll</button>' : `<span class="muted">${bad >= 3 ? 'Dead' : 'Stable'}</span>`}</div>`;
  })() : '';

  const e = econOf(t);
  const pip = (k, label) => `<button class="cv-pip ${k} ${e[k] ? 'used' : ''}" data-econ="${k}" title="${e[k] ? 'Used. Click to get it back' : 'Click to mark as used'}"><i></i>${label}</button>`;
  const turn = isTurn ? `<div class="cv-turn"><span class="cv-turn-tag">⚔ Your turn · round ${init.round}</span>
      <div class="cv-econ">${pip('action', 'Action')}${pip('bonus', 'Bonus')}${pip('reaction', 'Reaction')}</div>
      <button class="btn small primary" data-act="end-turn">End turn ✓</button></div>` : '';

  const spells = spellsOf(t);
  const feats = featuresOf(sheet);
  const tabs = [['actions', 'Actions'], spells.length && ['spells', 'Spells'], sheet && ['checks', 'Checks'], feats.length && ['features', 'Features']].filter(Boolean);
  if (!tabs.some(([k]) => k === tab)) tab = 'actions';
  const advSeg = `<div class="seg cv-adv">${[['dis', 'Disadv.'], ['', 'Normal'], ['adv', 'Adv.']].map(([k, l]) => `<button data-adv="${k}" class="${adv === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'actions') body = actionsHtml(t, sheet, d, spells, feats);
  else if (tab === 'spells') body = spellsTabHtml(t, sheet, d, spells);
  else if (tab === 'checks') body = checksHtml(t, d);
  else body = featuresTabHtml(feats);

  card.innerHTML = `${head}${vitals}${death}
    ${conditionsHtml(t, true)}${effectsHtml(t, true)}${turn}
    ${t.kind === 'npc' ? npcHtml(t) : ''}
    <nav class="cv-tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</nav>
    <div class="cv-tools">${advSeg}<span class="muted">Click a number to roll it. Shift-click damage for a crit.</span></div>
    <div class="cv-body">${body}</div>
    <div class="tc-actions">
      ${t.kind !== 'npc' ? '<button class="btn small" data-act="sheet">📋 Sheet</button>' : ''}
      ${t.sheet ? '<button class="btn small" data-act="rest-short" title="Spend hit dice to heal">☾ Short rest</button><button class="btn small" data-act="rest-long" title="Hit points, spell slots and abilities all come back">☀ Long rest</button>' : ''}
      <button class="btn small" data-act="edit">Edit</button>
      ${store.isGM ? `<button class="btn small" data-act="hide">${t.hidden ? '👁 Reveal' : '🙈 Hide'}</button>` : ''}
      <button class="btn small danger" data-act="delete">Remove</button>
    </div>`;
  card.onclick = (ev) => onClick(ev, s, t);
  card.querySelector('#hp-amt')?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') card.querySelector('[data-act=dmg]').click();
  });
}

function npcHtml(t) {
  return `<div class="npc-box">
      ${store.isGM && t.persona ? `<div class="persona"><b>${esc(t.persona.job)}</b> · ${esc(t.persona.race)}<br>Looks: ${esc(t.persona.look)}<br>Manner: ${esc(t.persona.manner)}<br><span title="Only you see this">Secret: ${esc(t.persona.want)}</span></div>` : ''}
      <button class="btn small primary" data-act="talk">💬 Talk to ${esc(t.name.split(' ')[0])}</button></div>`;
}

function conditionsHtml(t, mine) {
  const list = mine && showAll ? CONDITIONS : t.conditions || [];
  if (!list.length && !mine) return '';
  return `<div class="conds">${list.map((c) => {
    const on = (t.conditions || []).includes(c);
    return `<button class="cond ${on ? 'on' : ''}" data-cond="${c}" style="${on ? `background:${conditionColor(c)};${['invisible', 'paralyzed', 'stunned'].includes(c) ? '' : 'color:#fff'}` : ''}" ${mine ? '' : 'disabled'}>${c}</button>`;
  }).join('')}${mine ? `<button class="cond-toggle" data-act="conds">${showAll ? 'Done' : '＋ Condition'}</button>` : ''}
    ${mine && showAll ? '<label class="cond-rounds" title="Leave blank for a condition that lasts until you remove it">lasts <input id="cond-rounds" type="number" min="1" max="100" placeholder="∞" /> rounds</label>' : ''}</div>`;
}

function effectsHtml(t, mine) {
  if (!t.concentration && !t.effects?.length) return '';
  return `<div class="effects">${t.concentration ? `<span class="fx conc" title="Taking damage means a Constitution save to keep it">🧠 Concentrating: ${esc(t.concentration)}${mine ? ' <button data-act="drop-conc" title="Stop concentrating">×</button>' : ''}</span>` : ''}${(t.effects || []).filter((e) => !e.concentration || e.name !== t.concentration).map((e) => `<span class="fx">⏳ ${esc(e.name)} · ${e.rounds} round${e.rounds === 1 ? '' : 's'}${mine ? ` <button data-effect="${esc(e.id)}" title="End it now">×</button>` : ''}</span>`).join('')}${t.concentration ? (t.effects || []).filter((e) => e.concentration && e.name === t.concentration).map((e) => `<span class="fx">⏳ ${e.rounds} round${e.rounds === 1 ? '' : 's'} left</span>`).join('') : ''}</div>`;
}

// one row of the actions list: name, range, to-hit (or save DC), damage
function row({ icon, name, sub, range, hit, dc, dmg, eff, dmgLabel, heal, kind, extra = '', data = '', on = false, disabled = false, desc = '' }) {
  return `<div class="cv-row ${on ? 'on' : ''} ${disabled ? 'off' : ''}">
    <div class="cv-name" ${data}${desc ? ` title="${esc(desc)}"` : ''}><b>${icon ? `<span class="cv-ico">${icon}</span>` : ''}${esc(name)}</b>${sub ? `<small>${sub}</small>` : ''}</div>
    <div class="cv-range">${range ? esc(range) : ''}</div>
    <div class="cv-hitcell">${hit !== null && hit !== undefined ? `<button class="cv-roll hit" data-roll="hit" data-n="${hit}" data-name="${esc(name)}" data-kind="${kind || ''}" ${disabled ? 'disabled' : ''} title="Roll to hit">${sgn(hit)}</button>` : dc ? `<span class="cv-dc" title="Saving throw the target makes">${esc(dc)}</span>` : '<span class="cv-dash">—</span>'}</div>
    <div class="cv-dmgcell">${eff ? `<span class="cv-eff ${heal ? 'heal' : ''}" title="Rolled for you when you cast it">${esc(eff)}</span>` : ''}${dmg ? `<button class="cv-roll dmg ${heal ? 'heal' : ''}" data-roll="dmg" data-expr="${esc(dmg)}" data-name="${esc(name)}" data-label="${esc(dmgLabel || (heal ? 'healing' : 'damage'))}" data-kind="${kind || ''}" ${disabled ? 'disabled' : ''} title="Roll ${heal ? 'healing' : 'damage'}">${esc(dmg)}</button>` : ''}${extra}</div>
  </div>`;
}

function actionsHtml(t, sheet, d, spells, feats) {
  const atks = attacksOf(t);
  const sec = (title, cls, rows) => (rows.length ? `<section class="cv-sec ${cls}"><h4>${title}</h4><div class="cv-head"><span>Name</span><span>Range</span><span>Hit / DC</span><span>Damage</span></div>${rows.join('')}</section>` : '');
  const tgt = (i) => store.targeting?.attackerId === t.id && store.targeting.attackIndex === i;
  const atkRows = atks.map((a, i) => row({
    icon: a.kind === 'heal' ? '✚' : a.range > 1 ? '🏹' : '⚔', name: a.name,
    sub: `${a.kind === 'heal' ? 'Healing' : a.range > 1 ? 'Ranged attack' : 'Melee attack'}${a.count > 1 ? ` · ×${a.count} a turn` : ''}${a.uses !== undefined ? ` · ${a.uses} left` : ''}`,
    range: a.range > 1 ? `${a.range * 5} ft` : '5 ft', hit: a.kind === 'heal' ? null : a.bonus, dmg: a.damage, heal: a.kind === 'heal', kind: 'action',
    on: tgt(i), disabled: a.uses !== undefined && a.uses <= 0,
    extra: `<button class="cv-target ${tgt(i) ? 'on' : ''}" data-atk="${i}" title="Pick a target on the map: the table rolls and applies the damage" ${a.uses !== undefined && a.uses <= 0 ? 'disabled' : ''}>🎯</button>`,
  }));
  const spellRow = (x) => row({
    icon: x.heal ? '✚' : '✦', name: x.sp.name, sub: x.sp.level ? `${ORD[x.sp.level]}-level spell` : 'Cantrip', range: x.sp.range,
    hit: x.hit, dc: x.dc, dmg: x.sp.level ? null : x.dice, eff: x.sp.level ? x.dice : null, heal: x.heal, kind: x.slot, desc: x.sp.text,
    extra: x.sp.level ? castBtn(t, x) : '',
  });
  const featRow = (f) => row({ icon: '◈', name: f.name, sub: 'Feature', dmg: f.dice, dmgLabel: 'roll', kind: f.slot, desc: f.text });
  const melee = atks.findIndex((a) => a.kind !== 'heal' && a.range <= 1);
  const opp = melee >= 0 ? row({ icon: '↺', name: 'Opportunity attack', sub: `${esc(atks[melee].name)}, when a foe leaves your reach`, range: '5 ft', hit: atks[melee].bonus, dmg: atks[melee].damage, kind: 'reaction' }) : '';
  const basics = `<div class="cv-basics"><h5>Anyone can</h5><div class="cv-chips">${BASIC.map(([n]) => `<button class="chip ${openInfo === n ? 'on' : ''}" data-basic="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    ${openInfo ? (() => {
      const b = BASIC.find(([n]) => n === openInfo);
      return b ? `<div class="cv-info"><p><b>${esc(b[0])}.</b> ${esc(b[1])}</p><button class="btn small" data-take="${esc(b[0])}">${b[2] && d ? `🎲 Take it and roll ${esc(b[2])}` : 'Take this action'}</button></div>` : '';
    })() : ''}</div>`;
  const atkNames = new Set(atks.map((a) => a.name.toLowerCase()));
  const by = (slot) => [...spells.filter((x) => x.slot === slot && !atkNames.has(x.sp.name.toLowerCase())).map(spellRow), ...feats.filter((f) => f.slot === slot).map(featRow)];
  return `${sec('Actions', 'action', [...atkRows, ...by('action')])}${basics}
    ${sec('Bonus actions', 'bonus', by('bonus'))}
    ${sec('Reactions', 'reaction', [opp, ...by('reaction')].filter(Boolean))}`;
}

function castBtn(t, x) {
  const slots = t.sheet.slots || [];
  const ok = x.sp.level <= 0 || slots.slice(x.sp.level - 1).some((sl) => sl && sl.used < sl.max);
  return `<button class="cv-cast" data-cast="${esc(x.sp.name)}" data-kind="${x.slot}" ${ok ? '' : 'disabled title="No spell slots left. A rest brings them back."'}>Cast</button>`;
}

function spellsTabHtml(t, sheet, d, spells) {
  const slots = sheet.slots || [];
  const levels = [...new Set(spells.map((x) => x.sp.level))].sort((a, b) => a - b);
  if (spellLv !== 'all' && !levels.includes(Number(spellLv))) spellLv = 'all';
  const shownLv = spellLv === 'all' ? levels : [Number(spellLv)];
  const abil = sheet.spellAbility ? ABILITIES.find((a) => a.key === sheet.spellAbility)?.name : null;
  return `${abil ? `<div class="cv-spellstats"><div><small>Casting with</small><b>${esc(abil)}</b></div><div><small>Spell attack</small><b>${sgn(d.spellAttack)}</b></div><div><small>Save DC</small><b>${d.spellDC}</b></div></div>` : ''}
    <div class="cv-chips cv-lv"><button class="chip ${spellLv === 'all' ? 'on' : ''}" data-lv="all">All</button>${levels.map((lv) => `<button class="chip ${String(lv) === String(spellLv) ? 'on' : ''}" data-lv="${lv}">${lv ? ORD[lv] : 'Cantrips'}</button>`).join('')}</div>
    ${shownLv.map((lv) => {
      const sl = slots[lv - 1];
      const pips = lv && sl?.max ? `<span class="cv-slots" title="Spell slots: click one to mark it used or get it back">${Array.from({ length: sl.max }, (_, i) => `<button class="cv-slot ${i < sl.max - sl.used ? 'full' : ''}" data-slot="${lv}" data-i="${i}"></button>`).join('')}<small>${sl.max - sl.used}/${sl.max}</small></span>` : '';
      return `<section class="cv-sec spells"><h4>${lv ? `${ORD[lv]} level` : 'Cantrips'}${pips}</h4>
        <div class="cv-head"><span>Name</span><span>Range</span><span>Hit / DC</span><span>Effect</span></div>
        ${spells.filter((x) => x.sp.level === lv).map((x) => `<div class="cv-spell">
          ${row({ icon: x.heal ? '✚' : '✦', name: x.sp.name, sub: `${esc(x.sp.time)}${x.sp.school ? ` · ${esc(x.sp.school)}` : ''}${/concentration/i.test(x.sp.text) ? ' · <span class="cv-conc" title="Concentration">C</span>' : ''}`, range: x.sp.range, hit: x.hit, dc: x.dc, dmg: x.sp.level ? null : x.dice, eff: x.sp.level ? x.dice : null, heal: x.heal, kind: x.slot, extra: castBtn(t, x), data: `data-more="${esc(x.sp.name)}"` })}
          <p class="cv-desc" ${openInfo === `spell:${x.sp.name}` ? '' : 'hidden'}>${esc(x.sp.text)}${x.sp.level && x.dice ? ` <b>${x.heal ? 'Heals' : 'Rolls'} ${esc(x.dice)}.</b>` : ''}</p></div>`).join('')}</section>`;
    }).join('')}`;
}

function checksHtml(t, d) {
  const btn = (what, label, n) => `<button class="cv-check" data-check="${what}"><span>${label}</span><b>${sgn(n)}</b></button>`;
  return `<section class="cv-sec"><h4>Saving throws</h4><div class="cv-grid3">${ABILITIES.map((a) => btn(`save:${a.key}`, a.name.slice(0, 3).toUpperCase(), d.saves[a.key])).join('')}</div></section>
    <section class="cv-sec"><h4>Ability checks</h4><div class="cv-grid3">${ABILITIES.map((a) => btn(`check:${a.key}`, a.name.slice(0, 3).toUpperCase(), d.mods[a.key])).join('')}</div></section>
    <section class="cv-sec"><h4>Skills <small class="muted">passive Perception ${d.passivePerception}</small></h4><div class="cv-grid2">${SKILLS.map((sk) => btn(`skill:${sk.key}`, `${sk.name} <small>${sk.ability}</small>`, d.skills[sk.key])).join('')}</div></section>`;
}

function featuresTabHtml(feats) {
  return `<section class="cv-sec">${feats.map((f) => `<div class="cv-feat"><div><b>${esc(f.name)}</b>${f.slot !== 'other' ? `<span class="cv-tag ${f.slot}">${f.slot === 'bonus' ? 'bonus action' : f.slot}</span>` : ''}${f.text ? `<p>${esc(f.text)}</p>` : ''}</div>
    ${f.dice ? `<button class="cv-roll dmg" data-roll="dmg" data-expr="${esc(f.dice)}" data-name="${esc(f.name)}" data-label="roll" data-kind="${f.slot}">${esc(f.dice)}</button>` : ''}</div>`).join('')}</section>`;
}

// nothing selected: your tokens, and whose turn it is
function renderEmpty(card, s) {
  const tokens = Object.values(s?.tokens || {});
  const mine = tokens.filter((x) => canControl(x) && (x.owner === store.playerId || (store.isGM && x.kind !== 'pc')));
  const init = store.initiative;
  const cur = init?.active ? s?.tokens[init.entries[init.turn]?.tokenId] : null;
  const pick = (x) => `<button class="list-item" data-pick="${x.id}"><span class="dot" style="background:${x.color}"></span><span class="grow"><span class="title">${esc(x.name)}</span><span class="sub">HP ${x.hp}/${x.maxHp} · AC ${x.ac}</span></span></button>`;
  card.innerHTML = `
    ${cur ? `<div class="turn-banner">⚔ ${esc(cur.name)}’s turn${canControl(cur) ? ' — that’s yours' : ''}</div>` : ''}
    <p class="muted">Click a token on the map to see its attacks, spells, hit points and conditions here.</p>
    ${mine.length ? `<div class="section-title">${store.isGM ? 'Pick a token' : 'Your characters'}</div><div class="list">${mine.slice(0, 30).map(pick).join('')}</div>`
      : `<p class="muted">You don’t have a character on the map yet. Add one from the Tokens tab.</p>`}`;
  card.onclick = (e) => {
    const id = e.target.closest('[data-pick]')?.dataset.pick;
    if (!id) return;
    store.selected = id;
    emit('selection', id);
  };
}

async function onClick(e, s, t) {
  const more = e.target.closest('[data-more]');
  if (more && !e.target.closest('button')) {
    const k = `spell:${more.dataset.more}`;
    openInfo = openInfo === k ? null : k;
    return render();
  }
  const b = e.target.closest('button');
  if (!b) return;
  const ds = b.dataset;
  if (ds.cast) {
    send('char:cast', { sceneId: s.id, id: t.id, spell: ds.cast });
    spend(t, ds.kind);
    return;
  }
  if (ds.tab) {
    tab = ds.tab;
    openInfo = null;
    return render();
  }
  if (ds.adv !== undefined) {
    adv = ds.adv;
    return render();
  }
  if (ds.lv) {
    spellLv = ds.lv;
    return render();
  }
  if (ds.econ) {
    const ec = econOf(t);
    ec[ds.econ] = !ec[ds.econ];
    return render();
  }
  if (ds.basic) {
    openInfo = openInfo === ds.basic ? null : ds.basic;
    return render();
  }
  if (ds.take) {
    const bas = BASIC.find(([n]) => n === ds.take);
    send('chat', { text: `${t.name} takes the ${ds.take} action.` });
    if (bas?.[2] && t.sheet) rollCheck(t, `skill:${bas[2]}`);
    openInfo = null;
    econOf(t).action = !!turnKey(t) || econOf(t).action;
    return render();
  }
  if (ds.roll === 'hit') {
    const n = Number(ds.n) || 0;
    send('roll', { expr: `${d20()}${exprMod(n)}`, label: `${ds.name}: to hit${advTag()}`.slice(0, 60), as: t.name });
    spend(t, ds.kind);
    return;
  }
  if (ds.roll === 'dmg') {
    const crit = e.shiftKey && ds.label === 'damage';
    send('roll', { expr: crit ? doubled(ds.expr) : ds.expr, label: `${ds.name}: ${crit ? 'critical damage' : ds.label}`.slice(0, 60), as: t.name });
    if (ds.label !== 'damage') spend(t, ds.kind);
    return;
  }
  if (ds.check) return rollCheck(t, ds.check);
  if (ds.slot) {
    const sheet = cleanSheet(t.sheet);
    const sl = sheet.slots[Number(ds.slot) - 1];
    if (!sl) return;
    const left = sl.max - sl.used;
    sl.used = Number(ds.i) < left ? sl.used + 1 : sl.used - 1;
    sl.used = Math.max(0, Math.min(sl.max, sl.used));
    send('token:update', { sceneId: s.id, id: t.id, patch: { sheet } });
    return;
  }
  if (ds.act === 'deathsave') return send('char:deathsave', { sceneId: s.id, id: t.id });
  if (b.dataset.act === 'rest-long') return send('char:rest', { sceneId: s.id, id: t.id, kind: 'long' });
  if (b.dataset.act === 'rest-short') {
    const left = hitDiceLeft(t.sheet);
    if (!left) return toast('No hit dice left. A long rest brings half of them back.', 'error');
    const f = await modal(`<h2>☾ Short rest</h2><p class="muted">${esc(t.name)} has ${left} hit ${left === 1 ? 'die' : 'dice'} left. Each one heals its roll plus Constitution.</p>
      <label>Hit dice to spend<input name="dice" type="number" min="0" max="${left}" value="${Math.min(1, left)}" /></label>
      <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary">Rest</button></div>`);
    if (f) send('char:rest', { sceneId: s.id, id: t.id, kind: 'short', dice: Math.max(0, Math.min(left, Number(f.get('dice')) || 0)) });
    return;
  }
  const patch = (p) => send('token:update', { sceneId: s.id, id: t.id, patch: p });
  if (b.dataset.cond) {
    const c = b.dataset.cond;
    const set = new Set(t.conditions || []);
    const adding = !set.has(c);
    adding ? set.add(c) : set.delete(c);
    let effects = (t.effects || []).filter((x) => x.condition !== c);
    const rounds = Number($('#cond-rounds')?.value) || 0;
    if (adding && rounds) effects = [...effects, { id: `e${Date.now().toString(36)}`, name: c, rounds, condition: c }];
    patch({ conditions: [...set], effects });
    return;
  }
  if (b.dataset.effect) {
    const e = (t.effects || []).find((x) => x.id === b.dataset.effect);
    const effects = (t.effects || []).filter((x) => x.id !== b.dataset.effect);
    const conditions = e?.condition && !effects.some((x) => x.condition === e.condition) ? (t.conditions || []).filter((c) => c !== e.condition) : t.conditions || [];
    patch({ effects, conditions });
    return;
  }
  if (b.dataset.act === 'drop-conc') {
    send('concentration:drop', { sceneId: s.id, id: t.id });
    return;
  }
  if (b.dataset.atk !== undefined) {
    const i = Number(b.dataset.atk);
    const a = attacksOf(t)[i];
    if (store.targeting?.attackerId === t.id && store.targeting.attackIndex === i) store.targeting = null;
    else {
      store.targeting = { attackerId: t.id, attackIndex: i, range: a.range, heal: a.kind === 'heal' };
      spend(t, 'action');
      emit('hint', `${a.name}: click ${a.kind === 'heal' ? 'an ally to heal' : 'a target'} on the map. Esc cancels.`);
    }
    emit('targeting');
    return;
  }
  const amt = Math.abs(Number($('#hp-amt')?.value) || 0);
  switch (b.dataset.act) {
    case 'end-turn':
      send('initiative:end-turn');
      break;
    case 'conds':
      showAll = !showAll;
      render();
      break;
    case 'close':
      store.selected = null;
      emit('selection', null);
      break;
    case 'dmg': {
      if (!amt) return $('#hp-amt').focus();
      let temp = t.tempHp || 0;
      const fromTemp = Math.min(temp, amt);
      temp -= fromTemp;
      patch({ hp: Math.max(t.maxHp ? -t.maxHp : -999, t.hp - (amt - fromTemp)), tempHp: temp });
      if (t.conditions?.includes('concentrating')) emit('toast', { text: `${t.name} is concentrating: Con save DC ${Math.max(10, Math.floor(amt / 2))}` });
      break;
    }
    case 'heal':
      if (!amt) return $('#hp-amt').focus();
      patch({ hp: Math.min(t.maxHp || 9999, Math.max(0, t.hp) + amt) });
      break;
    case 'sheet':
      openSheet(s.id, t);
      break;
    case 'talk':
      talkTo(s.id, t);
      break;
    case 'init':
      send('initiative:roll', { tokenIds: [t.id] });
      break;
    case 'edit':
      tokenForm(t);
      break;
    case 'hide':
      patch({ hidden: !t.hidden });
      break;
    case 'delete': {
      const f = await modal(`<h2>Remove ${esc(t.name)}?</h2><p class="muted">The token will be taken off the map.</p>
        <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn danger">Remove</button></div>`);
      if (f) send('token:remove', { sceneId: s.id, id: t.id });
      break;
    }
    default:
  }
}

function rollCheck(t, what) {
  const d = derive(cleanSheet(t.sheet));
  const [kind, key] = what.split(':');
  const ab = ABILITIES.find((a) => a.key === key);
  const n = kind === 'save' ? d.saves[key] : kind === 'check' ? d.mods[key] : d.skills[key];
  const label = kind === 'save' ? `${ab.name} save` : kind === 'check' ? `${ab.name} check` : SKILLS.find((x) => x.key === key)?.name || key;
  send('roll', { expr: `${d20()}${exprMod(n)}`, label: `${label}${advTag()}`, as: t.name });
}

/** Say something to an NPC; it answers in a speech bubble and in chat. */
export async function talkTo(sceneId, t) {
  const f = await modal(`<h2>💬 Talk to ${esc(t.name)}</h2>
    <p class="muted">Say something in character. They’ll answer in a speech bubble and in the chat.</p>
    <label>You say<input name="text" maxlength="300" placeholder="Good day! Heard any news?" autocomplete="off" required /></label>
    <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary">Say it</button></div>`, {
    onOpen: (dlg) => dlg.querySelector('input').focus(),
  });
  const text = f?.get('text')?.trim();
  if (!text) return;
  const res = await request('npc:talk', { sceneId, id: t.id, text, speakerId: lastMine });
  if (res?.error) toast(res.error, 'error');
}
