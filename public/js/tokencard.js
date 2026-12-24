// Combat tab: the selected token's HP, AC, attacks, spells, conditions and quick actions.
import { store, on, currentScene, canControl, emit } from './store.js';
import { send } from './net.js';
import { $, esc, initials, modal } from './util.js';
import { conditionColor } from './board.js';
import { tokenForm, myTurn, showTab, currentView } from './sidebar.js';
import { spellByName } from './shared/spells.js';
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
    // (a hero picked while the Character tab is open shows up there instead)
    const here = currentView() === 'character' && canControl(sel) && sel.kind === 'pc';
    if (sel && !typing && !here) showTab('combat');
  });
  on('tokens', render);
  on('scene-view', render);
  on('players', render);
  on('initiative', render);
  on('targeting', render);
}

function render() {
  const card = $('#token-card');
  const s = currentScene();
  const t = s?.tokens[store.selected];
  if (!t) return renderEmpty(card, s);
  const mine = canControl(t);
  const init = store.initiative;
  const isTurn = mine && init.active && init.entries[init.turn]?.tokenId === t.id && (t.owner === store.playerId || store.isGM);
  const frac = t.maxHp > 0 ? Math.max(0, Math.min(1, t.hp / t.maxHp)) : 1;
  const barColor = frac > 0.5 ? 'var(--good)' : frac > 0.25 ? '#e0b84a' : 'var(--danger)';
  const owner = store.players[t.owner];
  const portrait = t.img
    ? `<div class="tc-portrait" style="background-image:url('${esc(t.img)}');background-color:${t.color}"></div>`
    : `<div class="tc-portrait" style="background:${t.color}">${esc(initials(t.name))}</div>`;
  card.innerHTML = `
    <div class="tc-head">
      ${portrait}
      <div style="flex:1;min-width:0">
        <div class="tc-name">${esc(t.name)}</div>
        <div class="tc-sub">${owner ? `Played by ${esc(owner.name)}` : t.kind === 'pc' ? 'Player character' : t.kind === 'npc' ? 'NPC' : 'Creature'}${t.hidden ? ' · hidden from players' : ''}</div>
      </div>
      ${mine ? `<div class="ac" title="Armor Class">${t.ac}<small>AC</small></div>` : ''}
      <button class="btn small ghost" data-act="close" title="Deselect">✕</button>
    </div>
    ${mine ? `
    <div class="tc-stats">
      <div class="hp">
        <div class="hp-bar"><i style="width:${frac * 100}%;background:${barColor}"></i></div>
        <div class="hp-text"><b>${t.hp}</b> / ${t.maxHp} HP${t.tempHp ? ` · +${t.tempHp} temp` : ''}</div>
      </div>
      <div class="hp-adjust">
        <input type="number" id="hp-amt" placeholder="Amt" min="0" />
        <button class="btn small danger" data-act="dmg">Damage</button>
        <button class="btn small" data-act="heal" style="color:#9fe6b2">Heal</button>
      </div>
    </div>` : ''}
    ${mine ? `${isTurn ? '<div class="turn-banner">⚔ Your turn — move, then pick an attack and click a target</div>' : ''}
    <div class="attacks">${attacksOf(t).map((a, i) => `<button class="atk-btn ${store.targeting?.attackerId === t.id && store.targeting.attackIndex === i ? 'on' : ''}" data-atk="${i}" ${a.uses !== undefined && a.uses <= 0 ? 'disabled' : ''}>
        <b>${a.kind === 'heal' ? '✚' : a.range > 1 ? '🏹' : '⚔'} ${esc(a.name)}</b>
        <small>${a.kind === 'heal' ? `heals ${esc(a.damage)}` : `+${a.bonus} to hit · ${esc(a.damage)}`} · ${a.range > 1 ? `${a.range * 5} ft` : 'melee'}${a.count > 1 ? ` · ×${a.count}` : ''}${a.uses !== undefined ? ` · ${a.uses} left` : ''}</small></button>`).join('')}
      ${isTurn ? '<button class="btn small primary" data-act="end-turn">End my turn ✓</button>' : ''}</div>` : ''}
    ${mine ? spellsHtml(t) : ''}
    ${t.kind === 'npc' ? `<div class="npc-box">
      ${store.isGM && t.persona ? `<div class="persona"><b>${esc(t.persona.job)}</b> · ${esc(t.persona.race)}<br>Looks: ${esc(t.persona.look)}<br>Manner: ${esc(t.persona.manner)}<br><span title="Only you see this">Secret: ${esc(t.persona.want)}</span></div>` : ''}
      <button class="btn small primary" data-act="talk">💬 Talk to ${esc(t.name.split(' ')[0])}</button></div>` : ''}
    <div class="conds">${(mine && showAll ? CONDITIONS : t.conditions || []).map((c) => {
      const on = (t.conditions || []).includes(c);
      return `<button class="cond ${on ? 'on' : ''}" data-cond="${c}" style="${on ? `background:${conditionColor(c)};${['invisible', 'paralyzed', 'stunned'].includes(c) ? '' : 'color:#fff'}` : ''}" ${mine ? '' : 'disabled'}>${c}</button>`;
    }).join('')}${mine ? `<button class="cond-toggle" data-act="conds">${showAll ? 'Done' : '＋ Condition'}</button>` : ''}
      ${mine && showAll ? '<label class="cond-rounds" title="Leave blank for a condition that lasts until you remove it">lasts <input id="cond-rounds" type="number" min="1" max="100" placeholder="∞" /> rounds</label>' : ''}</div>
    ${t.concentration || t.effects?.length ? `<div class="effects">${t.concentration ? `<span class="fx conc" title="Taking damage means a Constitution save to keep it">🧠 Concentrating: ${esc(t.concentration)}${mine ? ' <button data-act="drop-conc" title="Stop concentrating">×</button>' : ''}</span>` : ''}${(t.effects || []).filter((e) => !e.concentration || e.name !== t.concentration).map((e) => `<span class="fx">⏳ ${esc(e.name)} · ${e.rounds} round${e.rounds === 1 ? '' : 's'}${mine ? ` <button data-effect="${esc(e.id)}" title="End it now">×</button>` : ''}</span>`).join('')}${t.concentration ? (t.effects || []).filter((e) => e.concentration && e.name === t.concentration).map((e) => `<span class="fx">⏳ ${e.rounds} round${e.rounds === 1 ? '' : 's'} left</span>`).join('') : ''}</div>` : ''}
    ${!mine && t.sheet ? '<div class="tc-actions"><button class="btn small" data-act="sheet">📋 View sheet</button></div>' : ''}
    ${mine ? `<div class="tc-actions">
      ${t.kind !== 'npc' ? '<button class="btn small" data-act="sheet">📋 Sheet</button>' : ''}
      ${t.sheet ? '<button class="btn small" data-act="rest-short" title="Spend hit dice to heal">☾ Short rest</button><button class="btn small" data-act="rest-long" title="Hit points, spell slots and abilities all come back">☀ Long rest</button>' : ''}
      <button class="btn small" data-act="init">🎲 Roll initiative</button>
      <button class="btn small" data-act="edit">Edit</button>
      ${store.isGM ? `<button class="btn small" data-act="hide">${t.hidden ? '👁 Reveal to players' : '🙈 Hide from players'}</button>` : ''}
      <button class="btn small danger" data-act="delete">Remove</button>
    </div>` : ''}`;
  card.onclick = (e) => onClick(e, s, t);
  card.querySelector('#hp-amt')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') card.querySelector('[data-act=dmg]').click();
  });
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

const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
// spells the character knows, with slots and a Cast button for each
function spellsHtml(t) {
  const sh = t.sheet;
  const list = sh?.spellList || [];
  if (!list.length) return '';
  const slots = sh.slots || [];
  const freeAt = (lv) => slots.slice(lv - 1).some((sl) => sl && sl.used < sl.max);
  const known = list.map((n) => spellByName(n)).filter(Boolean).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  if (!known.length) return '';
  const pips = slots.map((sl, i) => (sl?.max ? `<span class="slot-pip" title="${ORD[i + 1]}-level slots">${ORD[i + 1]} <b>${sl.max - sl.used}</b>/${sl.max}</span>` : '')).join('');
  return `<div class="tc-spells">
    <div class="tc-spells-head"><b>Spells</b>${pips ? `<span class="slot-pips">${pips}</span>` : ''}</div>
    ${known.map((sp) => {
      const ok = sp.level <= 0 || freeAt(sp.level);
      return `<div class="tc-spell"><details><summary><b>${esc(sp.name)}</b> <small class="muted">${sp.level ? `${ORD[sp.level]} level` : 'cantrip'}${sp.range ? ` · ${esc(sp.range)}` : ''}</small></summary><p>${esc(sp.text)}</p></details>
        <button class="btn small" data-cast="${esc(sp.name)}" ${ok ? '' : 'disabled title="No spell slots left. A rest brings them back."'}>${sp.roll ? '🎲 ' : ''}Cast</button></div>`;
    }).join('')}
  </div>`;
}

async function onClick(e, s, t) {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.cast) {
    send('char:cast', { sceneId: s.id, id: t.id, spell: b.dataset.cast });
    return;
  }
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
