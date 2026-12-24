// Character sheet: click any ability, save or skill to roll it. The math is done for you.
import { store, canControl, on } from './store.js';
import { send, request } from './net.js';
import { $, $$, esc, modal } from './util.js';
import { ABILITIES, SKILLS, blankSheet, cleanSheet, derive, signed } from './shared/sheet.js';
import { importCharacter, exportCharacter, ddbCharacterId } from './shared/sheetimport.js';
import { openLevelUp } from './builder.js';
import { SPELLS, spellByName, spellsFor, spellCounts } from './shared/spells.js';
import { classOf, hitDieOf, hitDiceLeft } from './shared/play.js';

const LEVEL_NAME = (n) => (n ? `${n}${['st', 'nd', 'rd'][n - 1] || 'th'} level` : 'Cantrips');
const COINS = [['pp', 'Platinum'], ['gp', 'Gold'], ['ep', 'Electrum'], ['sp', 'Silver'], ['cp', 'Copper']];

let adv = '';

function deathHtml(sheet, editable) {
  const pips = (n, cls) => Array.from({ length: 3 }, (_, i) => `<i class="dpip ${cls} ${i < n ? 'on' : ''}"></i>`).join('');
  const { s, f } = sheet.death;
  const state = f >= 3 ? 'Dead.' : s >= 3 ? 'Stable at 0 hit points.' : 'Down at 0 hit points. Roll at the start of each turn: 10 or more passes.';
  return `<div class="death-saves ${f >= 3 ? 'dead' : ''}"><b>Death saves</b><span>Passed ${pips(s, 'pass')}</span><span>Failed ${pips(f, 'fail')}</span>
    <span class="muted">${state}</span>${editable && f < 3 && s < 3 ? '<button type="button" class="btn small primary" data-act="deathsave">🎲 Roll death save</button>' : ''}</div>`;
}

function spellbookHtml(sheet, editable) {
  const cls = classOf(sheet);
  const caster = cls && cls.caster !== 'none';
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
    return `<div class="sb-row"><details data-name="${esc(sp.name)}"><summary><b>${esc(sp.name)}</b>${sp.time ? `<small>${esc(sp.time)} · ${esc(sp.range)}${sp.school ? ` · ${esc(sp.school)}` : ''}</small>` : ''}</summary><p>${esc(sp.text)}</p></details>
      ${sp.level >= 0 && editable ? `<button type="button" class="btn small" data-cast="${esc(sp.name)}" ${ok ? '' : 'disabled title="No spell slots left. A rest brings them back."'}>${sp.roll ? '🎲 ' : ''}Cast</button>` : ''}
      ${editable ? `<button type="button" class="icon-btn" data-unlearn="${esc(sp.name)}" title="Take off the list">×</button>` : ''}</div>`;
  };
  const levels = [...groups.keys()].sort((a, b) => a - b);
  let hint = '';
  if (caster && sheet.spellAbility) {
    const c = spellCounts(cls.key, sheet.level, abilityModOf(sheet));
    const parts = [c.cantrips ? `${c.cantrips} cantrips` : '', c.spells ? `${c.spells} spells ${c.how}` : ''].filter(Boolean);
    if (parts.length) hint = `A level ${sheet.level} ${cls.name.toLowerCase()} gets ${parts.join(' and ')}.`;
  }
  const pool = (caster ? spellsFor(cls.key, Math.max(maxSlot, 0)) : SPELLS).filter((sp) => !sheet.spellList.some((n) => n.toLowerCase() === sp.name.toLowerCase()));
  const byLv = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((lv) => [lv, pool.filter((sp) => sp.level === lv)]).filter(([, l]) => l.length);
  return `<div class="spellbook"><h3>Spellbook ${hint ? `<small class="muted">${hint}</small>` : ''}</h3>
    ${levels.length ? levels.map((lv) => {
      const sl = sheet.slots[lv - 1];
      return `<div class="sb-level"><h4>${LEVEL_NAME(lv)}${lv && sl?.max ? ` <small class="muted">${sl.max - sl.used} of ${sl.max} slots left</small>` : ''}</h4>${groups.get(lv).map(row).join('')}</div>`;
    }).join('') : '<p class="muted">No spells yet.</p>'}
    ${editable && byLv.length ? `<div class="sb-add"><select id="sb-pick"><option value="">Add a spell…</option>${byLv.map(([lv, l]) => `<optgroup label="${LEVEL_NAME(lv)}">${l.map((sp) => `<option>${esc(sp.name)}</option>`).join('')}</optgroup>`).join('')}</select><button type="button" class="btn small" data-act="learn">Add</button></div>` : ''}
  </div>`;
}

const abilityModOf = (sheet) => Math.floor(((sheet.abilities[sheet.spellAbility] || 10) - 10) / 2);

export async function openSheet(sceneId, token) {
  const editable = canControl(token);
  let sheet = cleanSheet(token.sheet || blankSheet());
  adv = '';
  let importing = false;
  let importMsg = '';
  let resting = false;
  const html = () => {
    const d = derive(sheet);
    const ro = editable ? '' : 'disabled';
    const left = hitDiceLeft(sheet);
    return `<div class="sheet">
      <div class="sheet-head">
        <h2>${esc(token.name)}</h2>
        <div class="sheet-id">
          <label>Class <input name="cls" value="${esc(sheet.cls)}" placeholder="Fighter" maxlength="40" ${ro}/></label>
          <label>Ancestry <input name="race" value="${esc(sheet.race)}" placeholder="Human" maxlength="30" ${ro}/></label>
          <label>Level <input name="level" type="number" min="1" max="20" value="${sheet.level}" ${ro}/></label>
        </div>
        <div class="sheet-badges">
          <span title="Proficiency bonus"><b>${signed(d.prof)}</b>Prof.</span>
          <span title="Armor Class"><b>${token.ac}</b>AC</span>
          <span title="Hit points"><b>${token.hp}/${token.maxHp}</b>HP</span>
          <span title="Speed"><b>${token.speed || 30}</b>ft</span>
          <span title="Passive Perception"><b>${d.passivePerception}</b>Passive</span>
          <span title="Hit dice left: spend them on a short rest to heal"><b>${left}/${sheet.level}</b>d${hitDieOf(sheet)} hit dice</span>
          ${d.spellDC !== null ? `<span title="Spell save DC"><b>${d.spellDC}</b>Spell DC</span><span title="Spell attack"><b>${signed(d.spellAttack)}</b>Spell atk</span>` : ''}
        </div>
        <div class="seg sheet-adv">${[['dis', 'Disadv.'], ['', 'Normal'], ['adv', 'Adv.']].map(([k, l]) => `<button type="button" data-adv="${k}" class="${adv === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      </div>
      ${token.hp <= 0 ? deathHtml(sheet, editable) : ''}
      ${resting ? `<div class="sheet-import">
        <b>Short rest</b>
        <p class="muted">An hour of rest. Spend hit dice to heal: each one rolls a d${hitDieOf(sheet)} and adds your Constitution modifier (${signed(d.mods.con)}). You have ${left} left.${classOf(sheet)?.caster === 'pact' ? ' Your pact magic slots come back too.' : ''}</p>
        <div class="row"><label class="mini">Hit dice to spend <input id="rest-dice" type="number" min="0" max="${left}" value="${Math.min(left, token.hp < token.maxHp ? 1 : 0)}" /></label></div>
        <div class="row"><button type="button" class="btn" data-act="rest-cancel">Cancel</button><button type="button" class="btn primary" data-act="rest-go">Rest</button></div>
      </div>` : ''}
      ${importing ? `<div class="sheet-import">
        <b>Bring in a character</b>
        <p class="muted">Paste a D&amp;D Beyond character link (the character must be set to Public), choose a file exported from Emberhold or Foundry VTT, or paste a character from anywhere as text (ability scores, class and level, AC, HP, skills).</p>
        <div class="row"><input type="file" id="import-file" accept=".json,.txt,application/json,text/plain" /></div>
        <textarea id="import-text" rows="6" placeholder="https://www.dndbeyond.com/characters/12345678&#10;&#10;or&#10;&#10;Thorin, level 5 Dwarf Fighter&#10;STR 16 DEX 12 CON 15 INT 10 WIS 13 CHA 8&#10;AC 18, HP 44, Speed 25&#10;Saving throws: Str, Con&#10;Skills: Athletics, Perception"></textarea>
        ${importMsg ? `<div class="import-msg">${importMsg}</div>` : ''}
        <div class="row"><button type="button" class="btn" data-act="import-cancel">Cancel</button><button type="button" class="btn primary" data-act="import-go">Import</button></div>
      </div>` : importMsg ? `<div class="import-msg good">${importMsg}</div>` : ''}
      <p class="muted sheet-tip">Click any ability, save or skill to roll it.${editable ? ' Tick the boxes for proficiencies (twice for expertise).' : ''}</p>
      <div class="abilities">${ABILITIES.map((a) => `
        <div class="ab">
          <button type="button" class="ab-roll" data-roll="check:${a.key}" title="Roll ${a.name} check"><small>${a.name.slice(0, 3).toUpperCase()}</small><b>${signed(d.mods[a.key])}</b></button>
          <input name="ab-${a.key}" type="number" min="1" max="30" value="${sheet.abilities[a.key]}" ${ro} title="${a.name} score"/>
        </div>`).join('')}</div>
      <div class="sheet-cols">
        <div>
          <h3>Saving throws</h3>
          ${ABILITIES.map((a) => `<div class="skill">
            <button type="button" class="prof ${sheet.saves.includes(a.key) ? 'on' : ''}" data-save="${a.key}" ${ro} title="Proficient"></button>
            <button type="button" class="sk-roll" data-roll="save:${a.key}"><span>${a.name}</span><b>${signed(d.saves[a.key])}</b></button></div>`).join('')}
          <h3>Spell slots</h3>
          <label class="mini">Casting ability <select name="spellAbility" ${ro}><option value="">None</option>${ABILITIES.map((a) => `<option value="${a.key}" ${sheet.spellAbility === a.key ? 'selected' : ''}>${a.name}</option>`).join('')}</select></label>
          <div class="slots">${sheet.slots.map((sl, i) => `<div class="slot-row"><span>${i + 1}${['st', 'nd', 'rd'][i] || 'th'}</span>
            <input name="slot-${i}" type="number" min="0" max="9" value="${sl.max}" ${ro} title="Slots at this level"/>
            <span class="pips">${Array.from({ length: sl.max }, (_, k) => `<button type="button" class="pip ${k < sl.used ? 'used' : ''}" data-slot="${i}:${k}" ${ro} title="Click to spend or regain"></button>`).join('')}</span></div>`).join('')}</div>
        </div>
        <div>
          <h3>Skills</h3>
          ${SKILLS.map((sk) => `<div class="skill">
            <button type="button" class="prof ${sheet.skills[sk.key] === 2 ? 'exp' : sheet.skills[sk.key] ? 'on' : ''}" data-skill="${sk.key}" ${ro} title="Proficient (click twice for expertise)"></button>
            <button type="button" class="sk-roll" data-roll="skill:${sk.key}"><span>${sk.name} <small>${sk.ability}</small></span><b>${signed(d.skills[sk.key])}</b></button></div>`).join('')}
        </div>
      </div>
      ${spellbookHtml(sheet, editable)}
      <div class="sheet-text">
        <label>Features &amp; traits<textarea name="features" rows="4" ${ro}>${esc(sheet.features)}</textarea></label>
        <label>Spell notes<textarea name="spells" rows="3" ${ro} placeholder="Anything about your magic the list above doesn’t cover">${esc(sheet.spells)}</textarea></label>
        <div class="coins"><span>Coins</span>${COINS.map(([k, n]) => `<label title="${n} pieces">${k}<input name="coin-${k}" type="number" min="0" value="${sheet.coins[k]}" ${ro}/></label>`).join('')}</div>
        <label>Inventory<textarea name="inventory" rows="3" ${ro}>${esc(sheet.inventory)}</textarea></label>
        ${[['personality', 'Personality'], ['ideal', 'Ideal'], ['bond', 'Bond'], ['flaw', 'Flaw'], ['look', 'Looks']].map(([k, l]) => `<label>${l}<textarea name="bio-${k}" rows="2" ${ro}>${esc(sheet.bio[k])}</textarea></label>`).join('')}
        <label>Backstory<textarea name="bio-backstory" rows="3" ${ro}>${esc(sheet.bio.backstory)}</textarea></label>
        <label>Notes<textarea name="notes" rows="3" ${ro}>${esc(sheet.notes)}</textarea></label>
      </div>
    </div>
    <div class="actions">${editable ? `<button type="button" class="btn" data-act="rest-short" title="Spend hit dice to heal">☾ Short rest</button><button type="button" class="btn" data-act="rest-long" title="Hit points, spell slots and abilities all come back">☀ Long rest</button><button type="button" class="btn" data-act="levelup" title="Go up a level, with the math done for you">⬆ Level up</button><button type="button" class="btn" data-act="import" title="From a file or pasted text">Import</button>` : ''}<button type="button" class="btn" data-act="export" title="Save this character as a file">⬇ Export</button><span style="flex:1"></span><button class="btn" value="cancel">Close</button>${editable ? '<button class="btn primary">Save sheet</button>' : ''}</div>`;
  };

  const readForm = (form) => {
    const f = new FormData(form);
    sheet.cls = f.get('cls') ?? sheet.cls;
    sheet.race = f.get('race') ?? sheet.race;
    sheet.level = Number(f.get('level')) || sheet.level;
    for (const a of ABILITIES) sheet.abilities[a.key] = Number(f.get(`ab-${a.key}`)) || sheet.abilities[a.key];
    sheet.spellAbility = f.get('spellAbility') ?? sheet.spellAbility;
    sheet.slots = sheet.slots.map((sl, i) => {
      const max = Math.max(0, Math.min(9, Number(f.get(`slot-${i}`)) || 0));
      return { max, used: Math.min(sl.used, max) };
    });
    for (const k of ['features', 'spells', 'inventory', 'notes']) sheet[k] = f.get(k) ?? sheet[k];
    for (const k of Object.keys(sheet.bio)) sheet.bio[k] = f.get(`bio-${k}`) ?? sheet.bio[k];
    for (const [k] of COINS) if (f.has(`coin-${k}`)) sheet.coins[k] = Number(f.get(`coin-${k}`)) || 0;
    sheet = cleanSheet(sheet);
  };

  const result = await modal(html(), {
    onOpen(dlg) {
      dlg.classList.add('wide-modal');
      dlg.addEventListener('close', () => dlg.classList.remove('wide-modal'), { once: true });
      const form = dlg.querySelector('form');
      const rerender = () => {
        const scroll = form.querySelector('.sheet')?.scrollTop || 0;
        const open = new Set([...form.querySelectorAll('.sb-row details[open]')].map((x) => x.dataset.name));
        form.innerHTML = html();
        form.querySelectorAll('.sb-row details').forEach((x) => open.has(x.dataset.name) && (x.open = true));
        form.querySelector('.sheet').scrollTop = scroll;
      };
      const saveNow = () => send('token:update', { sceneId, id: token.id, patch: { sheet } });
      // spells, rests and death saves come back from the table: take the numbers they change
      const off = on('tokens', () => {
        const fresh = store.scenes[sceneId]?.tokens[token.id];
        if (!fresh || fresh === token) return;
        if (editable) readForm(form);
        const theirs = cleanSheet(fresh.sheet || blankSheet());
        sheet.slots = theirs.slots;
        sheet.hitDiceUsed = theirs.hitDiceUsed;
        sheet.death = theirs.death;
        token = fresh;
        rerender();
      });
      dlg.addEventListener('close', off, { once: true });
      form.addEventListener('change', async (e) => {
        if (e.target.id === 'import-file') {
          const file = e.target.files[0];
          if (file) form.querySelector('#import-text').value = (await file.text()).slice(0, 2_000_000);
          return;
        }
        if (e.target.id === 'import-text' || e.target.id === 'rest-dice' || e.target.id === 'sb-pick') return;
        if (!editable || e.target.matches('textarea')) return;
        readForm(form);
        rerender();
      });
      form.addEventListener('click', async (e) => {
        const b = e.target.closest('button[type=button]');
        if (!b) return;
        if (b.dataset.adv !== undefined) {
          adv = b.dataset.adv;
          $$('.sheet-adv button', form).forEach((x) => x.classList.toggle('on', x === b));
          return;
        }
        if (b.dataset.roll) return roll(token, sheet, b.dataset.roll);
        if (b.dataset.cast && editable) {
          readForm(form);
          saveNow();
          return send('char:cast', { sceneId, id: token.id, spell: b.dataset.cast });
        }
        if (b.dataset.act === 'export') return download(token, sheet);
        if (!editable) return;
        if (b.dataset.act === 'levelup') {
          readForm(form);
          const dlg = form.closest('dialog');
          const current = { ...token, sheet };
          dlg.close();
          setTimeout(async () => {
            const patch = await openLevelUp(current);
            if (patch) {
              Object.assign(token, patch);
              send('token:update', { sceneId, id: token.id, patch });
            } else Object.assign(token, { sheet });
            setTimeout(() => openSheet(sceneId, token), 60);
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
            importMsg = `Imported from ${esc(r.source)}: ${r.found.map(esc).join(' · ')}. Check it over, then press Save.`;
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
          // spending a slot saves straight away, so it's never lost
          send('token:update', { sceneId, id: token.id, patch: { sheet } });
        }
        rerender();
      });
    },
  });
  if (result && editable) {
    readForm($('#modal form'));
    send('token:update', { sceneId, id: token.id, patch: { sheet } });
  }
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
