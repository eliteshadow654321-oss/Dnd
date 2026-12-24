// Character sheet: click any ability, save or skill to roll it. The math is done for you.
import { store, canControl, on } from './store.js';
import { send, request } from './net.js';
import { $$, esc, modal, toast } from './util.js';
import { ABILITIES, SKILLS, blankSheet, cleanSheet, derive, signed } from './shared/sheet.js';
import { importCharacter, exportCharacter, ddbCharacterId } from './shared/sheetimport.js';
import { openLevelUp } from './builder.js';
import { SPELLS, spellByName, spellsFor, spellCounts } from './shared/spells.js';
import { classOf, hitDicePool, hitDiceLeft } from './shared/play.js';
import { classParts, reequip } from './shared/builder.js';
import { HEALS, addItem, changeItems, unpack } from './shared/items.js';
import { GROUPS, ITEMS, equippable, gearStats, itemName, pay, price, purse, trained, training, trainingText, weightOf } from './shared/gear.js';
import { initials } from './util.js';

const LEVEL_NAME = (n) => (n ? `${n}${['st', 'nd', 'rd'][n - 1] || 'th'} level` : 'Cantrips');
const COINS = [['pp', 'Platinum'], ['gp', 'Gold'], ['ep', 'Electrum'], ['sp', 'Silver'], ['cp', 'Copper']];

let adv = '';

const CS_TABS = [['actions', 'Actions'], ['spells', 'Spells'], ['items', 'Inventory'], ['features', 'Features'], ['about', 'About'], ['notes', 'Notes']];
const FIGHT = [['Attack', 'Swing, shoot or punch.'], ['Cast a spell', 'Most spells take your action.'], ['Dash', 'Move your speed again.'], ['Dodge', 'Attacks against you have disadvantage until your next turn.'], ['Disengage', 'Walk away without being hit for it.'], ['Help', 'Give a friend advantage on their next try.'],
  ['Hide', 'Roll Stealth to disappear.'], ['Ready', 'Wait for a moment you choose, then act.'], ['Search', 'Look for something.'], ['Use an object', 'Drink, pull, light or open it.'], ['Grapple', 'Grab them: your Athletics against their Athletics or Acrobatics.'], ['Shove', 'Push them back 5 ft or knock them down.']];

function deathHtml(sheet, editable) {
  const pips = (n, cls) => Array.from({ length: 3 }, (_, i) => `<i class="dpip ${cls} ${i < n ? 'on' : ''}"></i>`).join('');
  const { s, f } = sheet.death;
  const state = f >= 3 ? 'Dead.' : s >= 3 ? 'Stable at 0 hit points.' : 'Down at 0 hit points. Roll at the start of each turn: 10 or more passes.';
  return `<div class="death-saves ${f >= 3 ? 'dead' : ''}"><b>Death saves</b><span>Passed ${pips(s, 'pass')}</span><span>Failed ${pips(f, 'fail')}</span>
    <span class="muted">${state}</span>${editable && f < 3 && s < 3 ? '<button type="button" class="btn small primary" data-act="deathsave">🎲 Roll death save</button>' : ''}</div>`;
}

function spellbookHtml(sheet, editable) {
  const cls = classOf(sheet);
  const casters = classParts(sheet).filter((p) => p.cls.caster !== 'none');
  const caster = casters.length > 0 || (cls && cls.caster !== 'none');
  if (!caster && !sheet.spellList.length && !editable) return '';
  const maxSlot = sheet.slots.reduce((m, sl, i) => (sl.max ? i + 1 : m), 0);
  const known = sheet.spellList.map((n) => spellByName(n) || { name: n, level: -1, text: 'A spell from another source. Roll it from the dice box.' });
  const groups = new Map();
  for (const sp of known) {
    const lv = Math.max(0, sp.level);
    if (!groups.has(lv)) groups.set(lv, []);
    groups.get(lv).push(sp);
  }
  const freeAt = (lv) => sheet.slots.slice(lv - 1).some((sl) => sl.used < sl.max);
  const row = (sp) => {
    const ok = sp.level <= 0 || freeAt(sp.level);
    return `<div class="sb-row"><details data-name="${esc(sp.name)}"><summary><b>${esc(sp.name)}</b>${sp.time ? `<small>${esc(sp.time)} · ${esc(sp.range)}${sp.school ? ` · ${esc(sp.school)}` : ''}</small>` : ''}</summary><p>${esc(sp.text)}${sp.page ? ` <a href="${esc(sp.page)}" target="_blank" rel="noopener">Full rules</a>` : ''}</p></details>
      ${sp.level >= 0 && editable ? `<button type="button" class="btn small" data-cast="${esc(sp.name)}" ${ok ? '' : 'disabled title="No spell slots left. A rest brings them back."'}>${sp.roll ? '🎲 ' : ''}Cast</button>` : ''}
      ${editable ? `<button type="button" class="icon-btn" data-unlearn="${esc(sp.name)}" title="Take off the list">×</button>` : ''}</div>`;
  };
  const levels = [...groups.keys()].sort((a, b) => a - b);
  let hint = '';
  if (caster && sheet.spellAbility) {
    hint = casters.map((p) => {
      const c = spellCounts(p.key, p.lv, Math.floor(((sheet.abilities[p.cls.spellAbility] || 10) - 10) / 2));
      const parts = [c.cantrips ? `${c.cantrips} cantrips` : '', c.spells ? `${c.spells} spells ${c.how}` : ''].filter(Boolean);
      return parts.length ? `A level ${p.lv} ${p.cls.name.toLowerCase()} gets ${parts.join(' and ')}.` : '';
    }).join(' ');
  }
  const pool = (casters.length ? [...new Set(casters.flatMap((p) => spellsFor(p.key, Math.max(maxSlot, 0))))] : SPELLS).filter((sp) => !sheet.spellList.some((n) => n.toLowerCase() === sp.name.toLowerCase()));
  const byLv = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((lv) => [lv, pool.filter((sp) => sp.level === lv)]).filter(([, l]) => l.length);
  return `<div class="spellbook"><h3>Spells ${hint ? `<small class="muted">${hint}</small>` : ''}</h3>
    ${levels.length ? levels.map((lv) => {
      const sl = sheet.slots[lv - 1];
      return `<div class="sb-level"><h4>${LEVEL_NAME(lv)}${lv && sl?.max ? ` <small class="muted">${sl.max - sl.used} of ${sl.max} slots left</small>` : ''}</h4>${groups.get(lv).map(row).join('')}</div>`;
    }).join('') : '<p class="muted">No spells yet.</p>'}
    ${editable && byLv.length ? `<div class="sb-add"><select id="sb-pick"><option value="">Add a spell…</option>${byLv.map(([lv, l]) => `<optgroup label="${LEVEL_NAME(lv)}">${l.map((sp) => `<option>${esc(sp.name)}</option>`).join('')}</optgroup>`).join('')}</select><button type="button" class="btn small" data-act="learn">Add</button></div>` : ''}
  </div>`;
}

const abilityModOf = (sheet) => Math.floor(((sheet.abilities[sheet.spellAbility] || 10) - 10) / 2);

/** The sheet in a big window. */
export async function openSheet(sceneId, token, tab) {
  await modal('', {
    onOpen(dlg) {
      dlg.classList.add('wide-modal', 'sheet-modal');
      const stop = mountSheet(dlg.querySelector('form'), sceneId, token, { tab });
      dlg.addEventListener('close', () => {
        stop();
        dlg.classList.remove('wide-modal', 'sheet-modal');
      }, { once: true });
    },
  });
}

/** Draw a working sheet into a form. docked: the narrow one in the side panel. Returns a function that puts it away. */
export function mountSheet(form, sceneId, token, { docked = false, tab = 'actions', onTab } = {}) {
  const editable = canControl(token);
  let sheet = cleanSheet(token.sheet || blankSheet());
  adv = '';
  let importing = false;
  let importMsg = '';
  let resting = false;
  let editing = false;
  let shopping = false;
  let making = false; // the box for something of your own
  let openItem = -1; // the row that's unfolded
  let shopQ = '';
  const html = () => {
    if (docked) return dockHtml();
    const d = derive(sheet);
    const ro = editable ? '' : 'disabled';
    const left = hitDiceLeft(sheet);
    const parts = classParts(sheet);
    const frac = token.maxHp ? Math.max(0, Math.min(1, token.hp / token.maxHp)) : 1;
    const view = !editing;
    return `<div class="sheet cs">
      <header class="cs-head">
        ${token.img ? `<span class="cs-face" style="background-image:url('${esc(token.img)}')"></span>` : `<span class="cs-face" style="background-color:${esc(token.color || '#555')}">${esc(initials(token.name))}</span>`}
        <div class="cs-who"><h2>${esc(token.name)}</h2>${view ? `<p>${esc([`Level ${sheet.level}`, sheet.race, sheet.cls].filter(Boolean).join(' '))}${sheet.subclass ? ` · ${esc(sheet.subclass)}` : ''}</p>` : `<div class="sheet-id">
          <label>Class <input name="cls" value="${esc(sheet.cls)}" placeholder="Fighter" maxlength="60"/></label><label>Species <input name="race" value="${esc(sheet.race)}" placeholder="Human" maxlength="30"/></label><label>Level <input name="level" type="number" min="1" max="20" value="${sheet.level}"/></label></div>`}</div>
        <div class="cs-hp"><div class="cs-hpnum"><b>${token.hp}</b> / ${token.maxHp}<small>${token.tempHp ? `+${token.tempHp} temporary` : 'hit points'}</small></div><i><u style="width:${frac * 100}%;background:${frac > 0.5 ? 'var(--good)' : frac > 0.25 ? '#e0b84a' : 'var(--danger)'}"></u></i>
          ${editable ? '<div class="cs-hpset"><input id="cs-amt" type="number" min="0" placeholder="0" aria-label="How many hit points" /><button type="button" class="btn small danger" data-act="hurt">Damage</button><button type="button" class="btn small" data-act="mend">Heal</button></div>' : ''}</div>
      </header>
      ${editable ? `<div class="cs-bar"><button type="button" class="btn small" data-act="rest-short" title="Spend hit dice to heal">Short rest</button><button type="button" class="btn small" data-act="rest-long" title="Hit points, spell slots and abilities all come back">Long rest</button><button type="button" class="btn small" data-act="levelup">Level up</button><span></span>
        <button type="button" class="btn small ${editing ? 'primary' : ''}" data-act="editing">${editing ? 'Done editing' : 'Edit sheet'}</button><button type="button" class="btn small" data-act="import">Import</button><button type="button" class="btn small" data-act="export">Export</button></div>` : ''}
      ${token.hp <= 0 ? deathHtml(sheet, editable) : ''}
      ${restHtml()}
      ${importing ? `<div class="sheet-import">
        <b>Bring in a character</b>
        <p class="muted">Paste a D&amp;D Beyond character link (the character must be set to Public), choose a file exported from Emberhold or Foundry VTT, or paste a character from anywhere as text (ability scores, class and level, AC, HP, skills).</p>
        <div class="row"><input type="file" id="import-file" accept=".json,.txt,application/json,text/plain" /></div>
        <textarea id="import-text" rows="6" placeholder="https://www.dndbeyond.com/characters/12345678&#10;&#10;or&#10;&#10;Thorin, level 5 Dwarf Fighter&#10;STR 16 DEX 12 CON 15 INT 10 WIS 13 CHA 8&#10;AC 18, HP 44, Speed 25&#10;Saving throws: Str, Con&#10;Skills: Athletics, Perception"></textarea>
        ${importMsg ? `<div class="import-msg">${importMsg}</div>` : ''}
        <div class="row"><button type="button" class="btn" data-act="import-cancel">Cancel</button><button type="button" class="btn primary" data-act="import-go">Import</button></div>
      </div>` : importMsg ? `<div class="import-msg good">${importMsg}</div>` : ''}
      <div class="abilities">${ABILITIES.map((a) => `
        <div class="ab">
          <button type="button" class="ab-roll" data-roll="check:${a.key}" title="Roll a ${a.name} check"><small>${a.name.slice(0, 3)}<i>${a.name.slice(3)}</i></small><b>${signed(d.mods[a.key])}</b></button>
          ${view ? `<span>${sheet.abilities[a.key]}</span>` : `<input name="ab-${a.key}" type="number" min="1" max="30" value="${sheet.abilities[a.key]}" title="${a.name} score"/>`}
        </div>`).join('')}</div>
      <div class="cs-cols">
        <div class="cs-left">
          <section><h3>Saving throws</h3><div class="cs-saves">${ABILITIES.map((a) => `<div class="skill">
            <button type="button" class="prof ${sheet.saves.includes(a.key) ? 'on' : ''}" data-save="${a.key}" ${view ? 'disabled' : ''} title="Proficient"></button>
            <button type="button" class="sk-roll" data-roll="save:${a.key}"><span>${a.name.slice(0, 3)}</span><b>${signed(d.saves[a.key])}</b></button></div>`).join('')}</div></section>
          <section><h3>Skills</h3>${SKILLS.map((sk) => `<div class="skill">
            <button type="button" class="prof ${sheet.skills[sk.key] === 2 ? 'exp' : sheet.skills[sk.key] ? 'on' : ''}" data-skill="${sk.key}" ${view ? 'disabled' : ''} title="Proficient (click twice for expertise)"></button>
            <button type="button" class="sk-roll" data-roll="skill:${sk.key}"><span>${sk.name} <small>${sk.ability}</small></span><b>${signed(d.skills[sk.key])}</b></button></div>`).join('')}</section>
          <section><h3>Senses</h3><p>Passive Perception <b>${d.passivePerception}</b></p><p>Sees in the dark <b>${token.sight || 0} ft</b></p></section>
          ${parts.length ? `<section><h3>Training</h3><p><small class="muted">Armor</small><br>${esc(trainingText(training(parts, sheet.feats, sheet.ancestryKey)).armor)}</p><p><small class="muted">Weapons</small><br>${esc(trainingText(training(parts, sheet.feats, sheet.ancestryKey)).weapons)}</p></section>` : ''}
        </div>
        <div class="cs-right">
          <div class="cs-badges"><span><b>${token.ac}</b>Armor class</span><button type="button" data-act="initiative" title="Roll initiative"><b>${signed(token.initMod || 0)}</b>Initiative</button><span><b>${token.speed || 30}</b>Speed (ft)</span><span><b>${signed(d.prof)}</b>Proficiency</span><span title="${left} of ${sheet.level} hit dice left"><b>${left}/${sheet.level}</b>Hit dice</span>${d.spellDC !== null ? `<span><b>${d.spellDC}</b>Spell save</span>` : ''}</div>
          <nav class="cs-tabs">${CS_TABS.filter(([k]) => k !== 'spells' || sheet.spellList.length || parts.some((p) => p.cls.spellAbility) || editing).map(([k, l]) => `<button type="button" data-cs="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</nav>
          <div class="cs-body">${{ actions: actionsHtml, spells: spellsTab, items: itemsHtml, features: featuresHtml, about: aboutHtml, notes: notesHtml }[tab]()}</div>
        </div>
      </div>
    </div>
    <div class="actions">${advHtml()}<span class="muted" style="flex:1">${editable ? 'Click any number to roll it. Changes save by themselves.' : 'Click any number to roll it.'}</span><button class="btn primary" value="cancel">Close</button></div>`;
  };

  const advHtml = () => `<div class="seg sheet-adv">${[['dis', 'Disadvantage'], ['', 'Normal'], ['adv', 'Advantage']].map(([k, l]) => `<button type="button" data-adv="${k}" class="${adv === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;

  function restHtml() {
    if (!resting) return '';
    const left = hitDiceLeft(sheet);
    const pool = hitDicePool(sheet);
    return `<div class="sheet-import">
        <b>Short rest</b>
        <p class="muted">An hour of rest. Spend hit dice to heal: each one rolls and adds your Constitution modifier (${signed(derive(sheet).mods.con)}). You have ${left} left${left ? ` (${[...new Set(pool)].map((x) => `${pool.filter((y) => y === x).length}d${x}`).join(', ')})` : ''}.${classParts(sheet).some((p) => p.cls.caster === 'pact') ? ' Your pact magic slots come back too.' : ''}</p>
        <div class="row"><label class="mini">Hit dice to spend <input id="rest-dice" type="number" min="0" max="${left}" value="${Math.min(left, token.hp < token.maxHp ? 1 : 0)}" /></label></div>
        <div class="row"><button type="button" class="btn" data-act="rest-cancel">Cancel</button><button type="button" class="btn primary" data-act="rest-go">Rest</button></div>
      </div>`;
  }

  // the side panel: same sheet, one narrow column
  function dockHtml() {
    const d = derive(sheet);
    const frac = token.maxHp ? Math.max(0, Math.min(1, token.hp / token.maxHp)) : 1;
    const magic = sheet.spellList.length || classParts(sheet).some((p) => p.cls.spellAbility);
    const tabs = [['items', 'Inventory'], ['actions', 'Actions'], ...(magic ? [['spells', 'Spells']] : []), ['skills', 'Skills'], ['features', 'Features'], ['notes', 'Notes']];
    if (!tabs.some(([k]) => k === tab)) tab = 'items';
    return `<div class="sheet cs cs-dock">
      <header class="cs-head">
        <span class="cs-face" style="${token.img ? `background-image:url('${esc(token.img)}')` : `background-color:${esc(token.color || '#555')}`}">${token.img ? '' : esc(initials(token.name))}</span>
        <div class="cs-who"><h2>${esc(token.name)}</h2><p>${esc([`Level ${sheet.level}`, sheet.race, sheet.cls].filter(Boolean).join(' '))}</p></div>
        <button type="button" class="btn small" data-act="full" title="Everything at once, in a big window">Full sheet</button>
      </header>
      <div class="cs-hp"><div class="cs-hpnum"><b>${token.hp}</b> / ${token.maxHp}<small>${token.tempHp ? `+${token.tempHp} temporary` : 'hit points'}</small></div>
        <div class="cs-hpset"><input id="cs-amt" type="number" min="0" placeholder="0" aria-label="How many hit points" /><button type="button" class="btn small danger" data-act="hurt">Damage</button><button type="button" class="btn small" data-act="mend">Heal</button></div>
        <i><u style="width:${frac * 100}%;background:${frac > 0.5 ? 'var(--good)' : frac > 0.25 ? '#e0b84a' : 'var(--danger)'}"></u></i></div>
      ${token.hp <= 0 ? deathHtml(sheet, true) : ''}
      <div class="cs-badges"><span><b>${token.ac}</b>Armor</span><button type="button" data-act="initiative" title="Roll initiative"><b>${signed(token.initMod || 0)}</b>Initiative</button><span><b>${token.speed || 30}</b>Speed</span>${d.spellDC !== null ? `<span><b>${d.spellDC}</b>Spell save</span>` : `<span><b>${signed(d.prof)}</b>Proficiency</span>`}</div>
      ${restHtml()}
      <nav class="cs-tabs">${tabs.map(([k, l]) => `<button type="button" data-cs="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</nav>
      <div class="cs-body">${{ actions: actionsHtml, spells: spellsTab, items: itemsHtml, skills: skillsHtml, features: featuresHtml, notes: notesHtml }[tab]()}</div>
      <div class="cs-bar"><button type="button" class="btn small" data-act="rest-short" title="Spend hit dice to heal">Short rest</button><button type="button" class="btn small" data-act="rest-long" title="Hit points, spell slots and abilities all come back">Long rest</button><button type="button" class="btn small" data-act="levelup">Level up</button></div>
    </div>`;
  }
  function skillsHtml() {
    const d = derive(sheet);
    const line = (roll, name, n, on) => `<button type="button" class="sk-roll ${on ? 'good' : ''}" data-roll="${roll}"><span>${name}</span><b>${signed(n)}</b></button>`;
    return `${advHtml()}<p class="muted">Tap any of these to roll it.</p>
      <h3>Abilities</h3><div class="cs-pairs">${ABILITIES.map((a) => line(`check:${a.key}`, `${a.name} <small>${sheet.abilities[a.key]}</small>`, d.mods[a.key])).join('')}</div>
      <h3>Saving throws</h3><div class="cs-pairs">${ABILITIES.map((a) => line(`save:${a.key}`, a.name, d.saves[a.key], sheet.saves.includes(a.key))).join('')}</div>
      <h3>Skills</h3><div class="cs-pairs">${SKILLS.map((k) => line(`skill:${k.key}`, k.name, d.skills[k.key], sheet.skills[k.key])).join('')}</div>
      <p class="muted">Gold ones are what you’re trained in. Passive Perception ${d.passivePerception}.</p>`;
  }

  function actionsHtml() {
    const list = token.attacks || [];
    return `${docked && list.length ? advHtml() : ''}${list.length ? `<div class="table-scroll"><table class="cs-atk"><thead><tr><th>Attack</th><th>Range</th><th>To hit</th><th>Damage</th></tr></thead><tbody>${list.map((a, i) => `<tr><th>${esc(a.name)}${a.count > 1 ? ` <small>×${a.count} a turn</small>` : ''}${a.uses !== undefined ? ` <small>${a.uses} left</small>` : ''}</th><td>${(a.range || 1) * 5} ft</td>
        <td>${a.kind === 'heal' ? '–' : `<button type="button" class="cs-die" data-hit="${i}">${signed(a.bonus || 0)}</button>`}</td><td><button type="button" class="cs-die" data-dmg="${i}">${esc(a.damage)}</button>${a.kind === 'heal' ? ' <small>healing</small>' : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No attacks yet. Equip a weapon in Inventory.</p>'}
      ${editable && list.length ? '<p class="muted">To hit someone on the map, use the attack buttons in the Combat tab and click your target.</p>' : ''}
      <h3>What you can do in a fight</h3><p class="muted">On your turn: move, take one action, and maybe a bonus action.</p>
      <dl class="cs-acts">${FIGHT.map(([n, t]) => `<div><dt>${n}</dt><dd>${t}</dd></div>`).join('')}</dl>`;
  }
  function spellsTab() {
    const slots = sheet.slots.map((sl, i) => (sl.max || editing ? `<div class="slot-row"><span>${i + 1}${['st', 'nd', 'rd'][i] || 'th'}</span>
        ${editing ? `<input name="slot-${i}" type="number" min="0" max="9" value="${sl.max}" title="Slots at this level"/>` : ''}
        <span class="pips">${Array.from({ length: sl.max }, (_, k) => `<button type="button" class="pip ${k < sl.used ? 'used' : ''}" data-slot="${i}:${k}" ${editable ? '' : 'disabled'} title="Click to spend or regain"></button>`).join('')}</span></div>` : '')).join('');
    return `${slots ? `<h3>Spell slots</h3><div class="slots cs-slots">${slots}</div>` : ''}
      ${editing ? `<label class="mini">Casting ability <select name="spellAbility"><option value="">None</option>${ABILITIES.map((a) => `<option value="${a.key}" ${sheet.spellAbility === a.key ? 'selected' : ''}>${a.name}</option>`).join('')}</select></label>` : ''}
      ${spellbookHtml(sheet, editable)}
      ${editable || sheet.spells ? `<label>Spell notes<textarea name="spells" rows="2" ${editable ? '' : 'disabled'} placeholder="Anything about your magic the list above doesn’t cover">${esc(sheet.spells)}</textarea></label>` : ''}`;
  }
  function itemsHtml() {
    const items = sheet.items || [];
    const parts = classParts(sheet);
    const know = training(parts, sheet.feats, sheet.ancestryKey);
    const lb = weightOf(items);
    const max = sheet.abilities.str * 15;
    const near = () => Object.values(store.scenes[sceneId]?.tokens || {}).filter((t) => t.id !== token.id && !t.hidden && (t.kind === 'pc' || (store.isGM ? t.sheet : t.kind === 'npc')));
    const row = ([i, n]) => {
      const it = ITEMS[i.k];
      const unfit = it && parts.length && !trained(know, i.k);
      const open = editable && openItem === n;
      return `<div class="cs-item ${open ? 'open' : ''}">
        ${equippable(i) ? `<label class="cs-on" title="${i.on ? 'Put it away' : it.weapon ? 'Hold it' : 'Wear it'}"><input type="checkbox" data-wear="${n}" ${i.on ? 'checked' : ''} ${editable ? '' : 'disabled'} aria-label="Equip ${esc(itemName(i))}"/></label>` : '<span class="cs-on"></span>'}
        <${editable ? 'button type="button"' : 'div'} class="cs-name" data-row="${n}" ${editable ? `aria-expanded="${open}"` : ''}><b>${esc(itemName(i))}${i.n > 1 && !editable ? ` ×${i.n}` : ''}</b><small>${esc([i.name && it ? it.name : '', it?.text].filter(Boolean).join(': '))}${unfit ? `${it.text ? ' · ' : ''}not trained` : ''}</small>${i.text ? `<small class="cs-note">${esc(i.text)}</small>` : ''}</${editable ? 'button' : 'div'}>
        ${editable && HEALS[i.k] ? `<button type="button" class="btn small" data-use="${n}" title="Drink it: heals ${HEALS[i.k]}">Use</button>` : ''}
        ${editable ? `<span class="cs-qty"><button type="button" data-qty="${n}:-1" aria-label="One less">−</button><b>${i.n}</b><button type="button" data-qty="${n}:1" aria-label="One more">+</button></span>` : ''}
        ${open ? `<div class="cs-edit">
          <label>Name<input data-it="name" maxlength="60" value="${esc(i.name || it?.name || '')}"/></label>
          ${equippable(i) ? `<label>Magic bonus<select data-it="plus">${[0, 1, 2, 3].map((p) => `<option value="${p}" ${p === (i.plus || 0) ? 'selected' : ''}>${p ? `+${p}` : 'None'}</option>`).join('')}</select></label>` : ''}
          <label class="wide">What it does, or a note<textarea data-it="text" rows="2" maxlength="400">${esc(i.text || '')}</textarea></label>
          ${near().length ? `<div class="wide cs-give"><label>Give to<select id="cs-give-to">${near().map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>${i.n > 1 ? `<label>How many<input id="cs-give-n" type="number" min="1" max="${i.n}" value="1"/></label>` : ''}<button type="button" class="btn" data-give="${n}">Give</button></div>` : ''}
          <div class="wide row"><button type="button" class="btn small danger" data-drop="${n}">Remove</button><span style="flex:1"></span><button type="button" class="btn small" data-row="${n}">Done</button></div></div>` : ''}</div>`;
    };
    const have = purse(sheet.coins);
    const q = shopQ.toLowerCase();
    const all = items.map((i, n) => [i, n]);
    const onNow = all.filter(([i]) => i.on && equippable(i));
    const rest = all.filter(([i]) => !(i.on && equippable(i))).sort((a, b) => equippable(b[0]) - equippable(a[0]));
    const kinds = (g) => Object.values(ITEMS).filter((i) => i.group === g);
    return `<div class="cs-purse">${COINS.map(([k, n]) => `<label title="${n} pieces">${k}<input name="coin-${k}" type="number" min="0" value="${sheet.coins[k]}" ${editable ? '' : 'disabled'}/></label>`).join('')}</div>
      ${editable ? `<button type="button" class="btn primary cs-add" data-act="adding">${shopping ? 'Done adding' : '＋ Add an item'}</button>` : ''}
      ${editable && shopping ? `<div class="cs-shop">
        <div class="seg"><button type="button" data-make="" class="${making ? '' : 'on'}">Pick from the list</button><button type="button" data-make="1" class="${making ? 'on' : ''}">Make your own</button></div>
        ${making ? `<div class="cs-edit">
          <label class="wide">Name<input id="cs-custom" maxlength="60" placeholder="A strange key, Frostbrand…"/></label>
          <label class="wide">What is it?<select id="cs-kind"><option value="">Just a thing to carry</option>${GROUPS.slice(0, 3).map((g) => `<optgroup label="${g}">${kinds(g).map((i) => `<option value="${i.key}">Works like: ${esc(i.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
          <label>How many<input id="cs-many" type="number" min="1" max="999" value="1"/></label>
          <label>Magic bonus<select id="cs-plus"><option value="0">None</option><option value="1">+1</option><option value="2">+2</option><option value="3">+3</option></select></label>
          <label class="wide">What it does (if you like)<textarea id="cs-text" rows="2" maxlength="400" placeholder="Glows when orcs are near"></textarea></label>
          <button type="button" class="btn primary wide" data-act="custom">Add it</button></div>`
    : `<input type="search" id="cs-shop-q" placeholder="Search weapons, armor and gear" value="${esc(shopQ)}" aria-label="Search gear" />
        <div class="cs-shelf">${GROUPS.map((g) => [g, kinds(g).filter((i) => i.name.toLowerCase().includes(q))]).filter(([, l]) => l.length).map(([g, l]) => `<h4>${g}</h4>${l.map((i) => `<div><div><b>${esc(i.name)}</b><small>${esc(i.text)}</small></div><button type="button" class="btn small" data-take="${i.key}" title="Found it or was given it: no coins spent">Add</button><button type="button" class="btn small" data-buy="${i.key}" ${i.cost * 100 > have + 0.5 ? 'disabled title="Not enough coins"' : `title="Pay ${price(i.cost)} from your coins"`}>Buy ${price(i.cost)}</button></div>`).join('')}`).join('') || '<p class="muted">Nothing by that name. Press “Make your own” to add it.</p>'}</div>`}</div>` : ''}
      ${onNow.length ? `<div class="cs-items"><h3>Wearing and holding</h3>${onNow.map(row).join('')}</div>` : ''}
      ${sheet.items && parts.length ? gearStats(sheet, parts).notes.map((n) => `<p class="cb-warn">${esc(n)}</p>`).join('') : ''}
      ${rest.length ? `<div class="cs-items"><h3>Carrying</h3>${rest.map(row).join('')}</div>` : ''}
      ${items.length ? `<p class="${lb > max ? 'cb-warn' : 'muted'}">${lb} of ${max} lb carried.${editable ? ' Tap an item to add a note or give it to someone. Tick weapons and armor to use them.' : ''}</p>` : '<p class="muted">Nothing here yet.</p>'}
      ${sheet.inventory || (editable && !docked) ? `<label>Other things<textarea name="inventory" rows="3" ${editable ? '' : 'disabled'}>${esc(sheet.inventory)}</textarea></label>${editable && sheet.inventory.trim() ? '<button type="button" class="btn small" data-act="unpack" style="justify-self:start">Turn this list into items</button>' : ''}` : ''}`;
  }
  function featuresHtml() {
    if (editing) return `<label>Features and traits, one per line<textarea name="features" rows="18">${esc(sheet.features)}</textarea></label>`;
    const lines = sheet.features.split('\n').filter((l) => l.trim());
    return lines.map((l) => {
      const i = l.indexOf(':');
      return `<div class="cs-feat">${i > 0 && i < 90 ? `<b>${esc(l.slice(0, i))}</b><p>${esc(l.slice(i + 1).trim())}</p>` : `<p>${esc(l)}</p>`}</div>`;
    }).join('') || '<p class="muted">Nothing here yet.</p>';
  }
  function aboutHtml() {
    const box = (k, l, rows) => (editable ? `<label>${l}<textarea name="bio-${k}" rows="${rows}">${esc(sheet.bio[k])}</textarea></label>` : sheet.bio[k] ? `<div class="cs-feat"><b>${l}</b><p>${esc(sheet.bio[k])}</p></div>` : '');
    const line = (k, l) => (editable ? `<label>${l}<input name="bio-${k}" value="${esc(sheet.bio[k])}"/></label>` : sheet.bio[k] ? `<div class="cs-feat"><b>${l}</b><p>${esc(sheet.bio[k])}</p></div>` : '');
    return `<div class="cs-two">${line('alignment', 'Alignment')}${line('age', 'Age')}${line('height', 'Height')}${line('faith', 'Faith')}</div>
      <div class="cs-two">${box('personality', 'Personality', 2)}${box('ideal', 'Ideal', 2)}${box('bond', 'Bond', 2)}${box('flaw', 'Flaw', 2)}</div>${box('look', 'Looks', 2)}${box('backstory', 'Backstory', 6)}`;
  }
  function notesHtml() {
    return `<textarea name="notes" rows="16" ${editable ? '' : 'disabled'} placeholder="Names, clues, promises, grudges…" aria-label="Notes">${esc(sheet.notes)}</textarea>`;
  }

  const readForm = (form) => {
    const f = new FormData(form);
    sheet = structuredClone(sheet); // so the version from before the change stays as it was
    sheet.cls = f.get('cls') ?? sheet.cls;
    sheet.race = f.get('race') ?? sheet.race;
    sheet.level = Number(f.get('level')) || sheet.level;
    for (const a of ABILITIES) sheet.abilities[a.key] = Number(f.get(`ab-${a.key}`)) || sheet.abilities[a.key];
    sheet.spellAbility = f.get('spellAbility') ?? sheet.spellAbility;
    sheet.slots = sheet.slots.map((sl, i) => {
      const max = f.has(`slot-${i}`) ? Math.max(0, Math.min(9, Number(f.get(`slot-${i}`)) || 0)) : sl.max;
      return { max, used: Math.min(sl.used, max) };
    });
    for (const k of ['features', 'spells', 'inventory', 'notes']) sheet[k] = f.get(k) ?? sheet[k];
    for (const k of Object.keys(sheet.bio)) sheet.bio[k] = f.get(`bio-${k}`) ?? sheet.bio[k];
    for (const [k] of COINS) if (f.has(`coin-${k}`)) sheet.coins[k] = Number(f.get(`coin-${k}`)) || 0;
    sheet = cleanSheet(sheet);
  };

  const offs = [];
  const listen = (evt, fn, opt) => {
    form.addEventListener(evt, fn, opt);
    offs.push(() => form.removeEventListener(evt, fn, opt));
  };
  form.innerHTML = html();
  // leaving a box saves it and redraws; if that happens because a button is being pressed, let the press land first
  let pressing = false;
  let owed = false;
  const release = () => {
    if (!pressing) return;
    pressing = false;
    if (owed) rerender();
  };
  const lift = () => setTimeout(release, 60);
  listen('pointerdown', () => (pressing = true));
  window.addEventListener('pointerup', lift);
  window.addEventListener('pointercancel', lift);
  offs.push(() => {
    pressing = owed = false;
    window.removeEventListener('pointerup', lift);
    window.removeEventListener('pointercancel', lift);
  });
  const rerender = () => {
    owed = pressing;
    if (pressing) return;
    const scrolls = ['.sheet', '.cs-shelf'].map((q) => form.querySelector(q)?.scrollTop || 0);
    const box = docked && form.parentElement;
    const boxTop = box ? box.scrollTop : 0;
    const at = document.activeElement?.closest('form') === form ? document.activeElement : null;
    const spot = at && (at.id ? `#${at.id}` : at.name ? `[name="${at.name}"]` : at.dataset.it ? `[data-it="${at.dataset.it}"]` : '');
    const typed = at && at.matches('textarea, input') ? [at.value, at.selectionStart, at.selectionEnd] : null;
    const open = new Set([...form.querySelectorAll('.sb-row details[open]')].map((x) => x.dataset.name));
    form.innerHTML = html();
    form.querySelectorAll('.sb-row details').forEach((x) => open.has(x.dataset.name) && (x.open = true));
    ['.sheet', '.cs-shelf'].forEach((q, k) => form.querySelector(q) && (form.querySelector(q).scrollTop = scrolls[k]));
    if (box) box.scrollTop = boxTop;
    // keep the cursor where it was: other people's changes redraw this too
    const again = spot && form.querySelector(spot);
    if (again) {
      again.focus({ preventScroll: true });
      if (typed && again.type !== 'number') {
        again.value = typed[0];
        again.setSelectionRange?.(typed[1], typed[2]);
      } else if (typed) again.value = typed[0];
    }
  };
  let sent = 0; // when we last saved
  let later = 0;
  let typing = 0;
  const push = (patch) => {
    sent = Date.now();
    send('token:update', { sceneId, id: token.id, patch });
  };
  const applyPatch = (patch) => {
    token = { ...token, ...patch };
    if (patch.sheet) sheet = cleanSheet(patch.sheet);
    push(patch);
  };
  // worn and wielded things change armor and attacks with them
  const setItems = (items) => {
    readForm(form);
    applyPatch(changeItems({ ...token, sheet }, items));
    rerender();
  };
  const saveNow = () => push({ sheet });
  const editItem = (field, value) => {
    const i = { ...sheet.items[openItem], [field]: value };
    if (field === 'name' && (!value.trim() || value.trim() === ITEMS[i.k]?.name)) i.k ? delete i.name : (i.name = sheet.items[openItem].name);
    return sheet.items.map((x, k) => (k === openItem ? i : x));
  };
  // save words while they're being typed, without redrawing under the cursor
  const flush = () => {
    clearTimeout(typing);
    typing = 0;
    readForm(form);
    const note = form.querySelector('[data-it=text]');
    if (note && sheet.items?.[openItem]) sheet.items = editItem('text', note.value);
    saveNow();
  };
  // spells, rests, gifts and the DM change the sheet too. Right after our own save, wait for the echo to pass
  const sync = () => {
    const fresh = store.scenes[sceneId]?.tokens[token.id];
    if (!fresh || fresh === token) return;
    clearTimeout(later);
    const wait = sent + 600 - Date.now();
    if (wait > 0 || typing) {
      later = setTimeout(sync, Math.max(wait, 300));
      return;
    }
    const theirs = cleanSheet(fresh.sheet || blankSheet());
    const same = JSON.stringify(theirs) === JSON.stringify(sheet) && ['hp', 'maxHp', 'tempHp', 'ac', 'speed', 'initMod', 'name', 'img', 'color'].every((k) => fresh[k] === token[k]) && JSON.stringify(fresh.attacks) === JSON.stringify(token.attacks);
    if (JSON.stringify(theirs.items?.[openItem]) !== JSON.stringify(sheet.items?.[openItem])) openItem = -1;
    token = fresh;
    sheet = theirs;
    if (!same) rerender();
  };
  offs.push(on('tokens', sync));
  listen('change', async (e) => {
    if (e.target.id === 'import-file') {
      const file = e.target.files[0];
      if (file) form.querySelector('#import-text').value = (await file.text()).slice(0, 2_000_000);
      return;
    }
    if (!e.target.name && !e.target.dataset.it && e.target.dataset.wear === undefined) return; // boxes that wait for their button
    if (!editable) return;
    clearTimeout(typing);
    typing = 0;
    if (e.target.dataset.wear !== undefined) {
      const n = Number(e.target.dataset.wear);
      const it = ITEMS[sheet.items[n].k];
      // one suit of armor and one shield at a time
      return setItems(sheet.items.map((i, k) => (k === n ? { ...i, on: e.target.checked } : e.target.checked && ((it.armor && ITEMS[i.k]?.armor) || (it.shield && ITEMS[i.k]?.shield)) ? { ...i, on: false } : i)));
    }
    if (e.target.dataset.it) {
      const f = e.target.dataset.it;
      return setItems(editItem(f, f === 'plus' ? Number(e.target.value) : e.target.value));
    }
    const old = sheet;
    readForm(form);
    // a new ability score or level moves armor, attacks and initiative along with it
    if (/^(ab-|level$)/.test(e.target.name) && classParts(sheet).length) applyPatch(reequip({ ...token, sheet: old }, sheet.items, sheet));
    else saveNow();
    if (!e.target.matches('textarea')) rerender();
  });
  listen('input', (e) => {
    if (editable && e.target.matches('textarea[name], textarea[data-it]')) {
      clearTimeout(typing);
      typing = setTimeout(flush, 900);
    }
    if (e.target.id !== 'cs-shop-q') return;
    shopQ = e.target.value;
    shopping = true;
    rerender();
  });
  listen('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('input')) return;
    e.preventDefault(); // Enter in a box shouldn't close the sheet
    if (e.target.id === 'cs-amt') form.querySelector('[data-act=hurt]').click();
    else if (e.target.id === 'cs-custom') form.querySelector('[data-act=custom]').click();
    else e.target.blur();
  });
  listen('click', async (e) => {
    pressing = false;
    if (owed) setTimeout(() => owed && form.isConnected && rerender(), 0);
    const b = e.target.closest('button[type=button]');
    if (!b) return;
    if (b.dataset.adv !== undefined) {
      adv = b.dataset.adv;
      $$('.sheet-adv button', form).forEach((x) => x.classList.toggle('on', x === b));
      return;
    }
    if (b.dataset.cs) {
      if (editable) readForm(form);
      tab = b.dataset.cs;
      onTab?.(tab);
      return rerender();
    }
    if (b.dataset.roll) return roll(token, sheet, b.dataset.roll);
    if (b.dataset.hit !== undefined || b.dataset.act === 'initiative') {
      const a = token.attacks?.[b.dataset.hit];
      const mod = a ? a.bonus || 0 : token.initMod || 0;
      return send('roll', { expr: `${adv ? `2d20${adv === 'adv' ? 'kh1' : 'kl1'}` : '1d20'}${mod ? signed(mod) : ''}`, label: `${a ? `${a.name} to hit` : 'Initiative'}${adv ? (adv === 'adv' ? ' (adv.)' : ' (disadv.)') : ''}`, as: token.name });
    }
    if (b.dataset.dmg !== undefined) {
      const a = token.attacks[b.dataset.dmg];
      return send('roll', { expr: a.damage, label: `${a.name} ${a.kind === 'heal' ? 'healing' : 'damage'}`, as: token.name });
    }
    if (b.dataset.cast && editable) {
      readForm(form);
      saveNow();
      return send('char:cast', { sceneId, id: token.id, spell: b.dataset.cast });
    }
    if (b.dataset.act === 'export') return download(token, sheet);
    if (!editable) return;
    if (b.dataset.act === 'editing') {
      readForm(form);
      editing = !editing;
      return rerender();
    }
    if (b.dataset.act === 'hurt' || b.dataset.act === 'mend') {
      const box = form.querySelector('#cs-amt');
      const n = Math.abs(Math.round(Number(box.value))) || 0;
      if (!n) return box.focus();
      box.value = '';
      readForm(form);
      if (b.dataset.act === 'mend') applyPatch({ hp: Math.min(token.maxHp || 9999, Math.max(0, token.hp) + n) });
      else {
        const soak = Math.min(token.tempHp || 0, n);
        applyPatch({ hp: Math.max(0, token.hp - (n - soak)), ...(soak ? { tempHp: token.tempHp - soak } : {}) });
      }
      return rerender();
    }
    if (b.dataset.act === 'full') {
      if (typing) flush();
      return openSheet(sceneId, { ...token, sheet });
    }
    if (b.dataset.act === 'adding') {
      readForm(form);
      shopping = !shopping;
      shopQ = '';
      rerender();
      return form.querySelector('#cs-shop-q, #cs-custom')?.focus();
    }
    if (b.dataset.make !== undefined) {
      readForm(form);
      making = !!b.dataset.make;
      rerender();
      return form.querySelector('#cs-shop-q, #cs-custom')?.focus();
    }
    if (b.dataset.row !== undefined) {
      if (typing) flush();
      openItem = openItem === Number(b.dataset.row) ? -1 : Number(b.dataset.row);
      return rerender();
    }
    if (b.dataset.drop !== undefined) {
      openItem = -1;
      return setItems(sheet.items.filter((_, k) => k !== Number(b.dataset.drop)));
    }
    if (b.dataset.use !== undefined) return send('item:use', { sceneId, id: token.id, at: Number(b.dataset.use) });
    if (b.dataset.give !== undefined) {
      if (typing) flush();
      const at = Number(b.dataset.give);
      const res = await request('item:give', { sceneId, id: token.id, at, name: itemName(sheet.items[at]), to: form.querySelector('#cs-give-to').value, n: Number(form.querySelector('#cs-give-n')?.value) || 1 });
      if (res?.error) return toast(res.error, 'error');
      openItem = -1;
      return sync();
    }
    if (b.dataset.act === 'unpack') {
      readForm(form);
      applyPatch({ sheet: unpack(sheet) });
      form.querySelectorAll('.cs-purse input, [name=inventory]').forEach((x) => x.remove());
      return rerender();
    }
    if (b.dataset.qty) {
      openItem = -1;
      const [n, by] = b.dataset.qty.split(':').map(Number);
      return setItems(sheet.items.map((i, k) => (k === n ? { ...i, n: i.n + by } : i)).filter((i) => i.n > 0));
    }
    if (b.dataset.take || b.dataset.buy || b.dataset.act === 'custom') {
      const key = b.dataset.take || b.dataset.buy;
      const val = (q) => form.querySelector(q)?.value;
      const name = val('#cs-custom')?.trim();
      if (!key && !name) return form.querySelector('#cs-custom').focus();
      readForm(form);
      if (b.dataset.buy) {
        const coins = pay(sheet.coins, ITEMS[key].cost);
        if (!coins) return;
        sheet.coins = coins;
      }
      const item = key ? { k: key, n: 1 } : { ...(val('#cs-kind') ? { k: val('#cs-kind') } : {}), name, n: Math.max(1, Math.min(999, Number(val('#cs-many')) || 1)), ...(val('#cs-kind') && Number(val('#cs-plus')) ? { plus: Number(val('#cs-plus')) } : {}), ...(val('#cs-text')?.trim() ? { text: val('#cs-text').trim() } : {}) };
      const items = addItem(sheet.items, item);
      if (!items) return toast('That’s as much as one character can carry.', 'error');
      form.querySelectorAll('.cs-purse input, #cs-custom, #cs-text').forEach((x) => x.remove()); // the new numbers win over the old boxes
      setItems(items);
      toast(`${key ? ITEMS[key].name : name} added${b.dataset.buy ? ` for ${price(ITEMS[key].cost)}` : ''}.`, 'good');
      return;
    }
    if (b.dataset.act === 'levelup') {
      readForm(form);
      const dlg = form.closest('dialog');
      const current = { ...token, sheet };
      dlg?.close();
      setTimeout(async () => {
        const patch = await openLevelUp(current);
        if (patch) {
          Object.assign(token, patch);
          send('token:update', { sceneId, id: token.id, patch });
        } else Object.assign(token, { sheet });
        if (dlg) setTimeout(() => openSheet(sceneId, token), 60);
        else {
          sheet = cleanSheet(token.sheet);
          rerender();
        }
      }, 60);
      return;
    }
    if (b.dataset.act === 'deathsave') return send('char:deathsave', { sceneId, id: token.id });
    if (b.dataset.act === 'rest-short' || b.dataset.act === 'rest-cancel') {
      readForm(form);
      resting = b.dataset.act === 'rest-short';
      importing = false;
      rerender();
      return;
    }
    if (b.dataset.act === 'rest-go' || b.dataset.act === 'rest-long') {
      const dice = Number(form.querySelector('#rest-dice')?.value) || 0;
      readForm(form);
      saveNow();
      resting = false;
      send('char:rest', { sceneId, id: token.id, kind: b.dataset.act === 'rest-long' ? 'long' : 'short', dice });
      rerender();
      return;
    }
    if (b.dataset.act === 'learn') {
      const name = form.querySelector('#sb-pick')?.value;
      readForm(form);
      if (name && !sheet.spellList.includes(name)) {
        sheet.spellList = [...sheet.spellList, name];
        saveNow();
      }
      rerender();
      return;
    }
    if (b.dataset.unlearn) {
      readForm(form);
      sheet.spellList = sheet.spellList.filter((n) => n !== b.dataset.unlearn);
      saveNow();
      rerender();
      return;
    }
    if (b.dataset.act === 'import' || b.dataset.act === 'import-cancel') {
      readForm(form);
      importing = b.dataset.act === 'import';
      importMsg = '';
      rerender();
      if (importing) form.querySelector('#import-text')?.focus();
      return;
    }
    if (b.dataset.act === 'import-go') {
      const textBox = form.querySelector('#import-text');
      try {
        let input = textBox.value;
        if (ddbCharacterId(input) && !input.trim().startsWith('{')) {
          b.disabled = true;
          b.textContent = 'Fetching from D&D Beyond…';
          const got = await request('ddb:fetch', { url: input });
          if (got?.error) throw new Error(got.error);
          input = got.json;
        }
        const r = importCharacter(input);
        sheet = r.sheet;
        const patch = { sheet };
        for (const k of ['name', 'ac', 'maxHp', 'hp', 'speed', 'initMod', 'attacks']) if (r[k] !== undefined && r[k] !== '') patch[k] = r[k];
        Object.assign(token, patch);
        send('token:update', { sceneId, id: token.id, patch });
        importing = false;
        importMsg = `Imported from ${esc(r.source)}: ${r.found.map(esc).join(' · ')}. Check it over.`;
      } catch (err) {
        const keep = textBox.value;
        importMsg = esc(err.message);
        rerender();
        form.querySelector('#import-text').value = keep;
        return;
      }
      rerender();
      return;
    }
    readForm(form);
    if ((b.dataset.save || b.dataset.skill) && !editing) return;
    if (b.dataset.save) {
      const set = new Set(sheet.saves);
      set.has(b.dataset.save) ? set.delete(b.dataset.save) : set.add(b.dataset.save);
      sheet.saves = [...set];
    } else if (b.dataset.skill) {
      const k = b.dataset.skill;
      sheet.skills[k] = ((sheet.skills[k] || 0) + 1) % 3;
      if (!sheet.skills[k]) delete sheet.skills[k];
    } else if (b.dataset.slot) {
      const [i, k] = b.dataset.slot.split(':').map(Number);
      sheet.slots[i].used = k < sheet.slots[i].used ? k : k + 1;
    }
    saveNow();
    rerender();
  });
  return () => {
    offs.forEach((f) => f());
    clearTimeout(later);
    if (typing) flush(); // whatever was still being typed
  };
}

function download(token, sheet) {
  const data = exportCharacter({ ...token, sheet });
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(token.name || 'character').replace(/[^\w\- ]+/g, '').trim() || 'character'}.emberhold.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function roll(token, sheet, what) {
  const d = derive(sheet);
  const [kind, key] = what.split(':');
  let mod;
  let label;
  if (kind === 'check') {
    mod = d.mods[key];
    label = `${ABILITIES.find((a) => a.key === key).name} check`;
  } else if (kind === 'save') {
    mod = d.saves[key];
    label = `${ABILITIES.find((a) => a.key === key).name} save`;
  } else {
    mod = d.skills[key];
    label = SKILLS.find((s) => s.key === key).name;
  }
  const m = mod ? signed(mod) : '';
  const expr = adv ? `2d20${adv === 'adv' ? 'kh1' : 'kl1'}${m}` : `1d20${m}`;
  send('roll', { expr, label: `${label}${adv ? (adv === 'adv' ? ' (adv.)' : ' (disadv.)') : ''}`, as: token.name });
}
