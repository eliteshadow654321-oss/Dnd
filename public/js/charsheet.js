// Character sheet: click any ability, save or skill to roll it. The math is done for you.
import { store, canControl } from './store.js';
import { send } from './net.js';
import { $, $$, esc, modal } from './util.js';
import { ABILITIES, SKILLS, blankSheet, cleanSheet, derive, signed } from './shared/sheet.js';
import { importCharacter, exportCharacter } from './shared/sheetimport.js';
import { openLevelUp } from './builder.js';

let adv = '';

export async function openSheet(sceneId, token) {
  const editable = canControl(token);
  let sheet = cleanSheet(token.sheet || blankSheet());
  adv = '';
  let importing = false;
  let importMsg = '';
  const html = () => {
    const d = derive(sheet);
    const ro = editable ? '' : 'disabled';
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
          ${d.spellDC !== null ? `<span title="Spell save DC"><b>${d.spellDC}</b>Spell DC</span><span title="Spell attack"><b>${signed(d.spellAttack)}</b>Spell atk</span>` : ''}
        </div>
        <div class="seg sheet-adv">${[['dis', 'Disadv.'], ['', 'Normal'], ['adv', 'Adv.']].map(([k, l]) => `<button type="button" data-adv="${k}" class="${adv === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      </div>
      ${importing ? `<div class="sheet-import">
        <b>Bring in a character</b>
        <p class="muted">Choose a file exported from Emberhold or Foundry VTT, or paste a character from anywhere as text (ability scores, class and level, AC, HP, skills).</p>
        <div class="row"><input type="file" id="import-file" accept=".json,.txt,application/json,text/plain" /></div>
        <textarea id="import-text" rows="6" placeholder="Thorin, level 5 Dwarf Fighter&#10;STR 16 DEX 12 CON 15 INT 10 WIS 13 CHA 8&#10;AC 18, HP 44, Speed 25&#10;Saving throws: Str, Con&#10;Skills: Athletics, Perception"></textarea>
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
      <div class="sheet-text">
        <label>Features &amp; traits<textarea name="features" rows="4" ${ro}>${esc(sheet.features)}</textarea></label>
        <label>Spells<textarea name="spells" rows="4" ${ro}>${esc(sheet.spells)}</textarea></label>
        <label>Inventory<textarea name="inventory" rows="3" ${ro}>${esc(sheet.inventory)}</textarea></label>
        <label>Notes<textarea name="notes" rows="3" ${ro}>${esc(sheet.notes)}</textarea></label>
      </div>
    </div>
    <div class="actions">${editable ? `<button type="button" class="btn" data-act="levelup" title="Go up a level, with the math done for you">⬆ Level up</button><button type="button" class="btn" data-act="import" title="From a file or pasted text">Import</button>` : ''}<button type="button" class="btn" data-act="export" title="Save this character as a file">⬇ Export</button><span style="flex:1"></span><button class="btn" value="cancel">Close</button>${editable ? '<button class="btn primary">Save sheet</button>' : ''}</div>`;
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
    sheet = cleanSheet(sheet);
  };

  const result = await modal(html(), {
    onOpen(dlg) {
      dlg.classList.add('wide-modal');
      dlg.addEventListener('close', () => dlg.classList.remove('wide-modal'), { once: true });
      const form = dlg.querySelector('form');
      const rerender = () => {
        const scroll = form.querySelector('.sheet')?.scrollTop || 0;
        form.innerHTML = html();
        form.querySelector('.sheet').scrollTop = scroll;
      };
      form.addEventListener('change', async (e) => {
        if (e.target.id === 'import-file') {
          const file = e.target.files[0];
          if (file) form.querySelector('#import-text').value = (await file.text()).slice(0, 2_000_000);
          return;
        }
        if (e.target.id === 'import-text') return;
        if (!editable || e.target.matches('textarea')) return;
        readForm(form);
        rerender();
      });
      form.addEventListener('click', (e) => {
        const b = e.target.closest('button[type=button]');
        if (!b) return;
        if (b.dataset.adv !== undefined) {
          adv = b.dataset.adv;
          $$('.sheet-adv button', form).forEach((x) => x.classList.toggle('on', x === b));
          return;
        }
        if (b.dataset.roll) return roll(token, sheet, b.dataset.roll);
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
            const r = importCharacter(textBox.value);
            sheet = r.sheet;
            const patch = { sheet };
            for (const k of ['name', 'ac', 'maxHp', 'hp', 'speed', 'attacks']) if (r[k] !== undefined && r[k] !== '') patch[k] = r[k];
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
