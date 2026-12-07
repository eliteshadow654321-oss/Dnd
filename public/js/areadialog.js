// "Roll saves" for a spell area on the map: pick the save and damage (or a spell to fill them in),
// and the table rolls for everyone inside, applies damage, conditions and concentration checks.
import { store, on, currentScene } from './store.js';
import { request, send } from './net.js';
import { esc, modal, toast } from './util.js';
import { templateGeom } from './shared/areas.js';
import { tokenInCells, saveMod, spellSave, spellDuration, SAVE_ABILITIES, ABILITY_NAME } from './shared/effects.js';
import { SPELLS } from './shared/spells.js';
import { derive, cleanSheet } from './shared/sheet.js';

const CONDITIONS = ['blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'paralyzed', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'];
const SAVE_SPELLS = SPELLS.filter((s) => spellSave(s));
const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);
let last = { save: 'dex', dc: 13, damage: '', half: true, condition: '', rounds: 0, spell: '' };

export function initAreaDialog() {
  on('area', (id) => openArea(id));
}

async function openArea(drawingId) {
  const s = currentScene();
  const d = s?.drawings?.find((x) => x.id === drawingId);
  if (!d) return;
  if (!store.isGM && d.owner !== store.playerId) return toast('Only the person who placed this area, or the GM, can roll for it.', 'error');
  const g = templateGeom(d, s.map);
  const caught = Object.values(s.tokens).filter((t) => tokenInCells(t, g.cells, s.map) && (store.isGM || !t.hidden));
  if (!caught.length) {
    const f = await modal(`<h2>Nobody is inside this area</h2><p class="muted">Draw it over some creatures to roll their saves, or remove it.</p>
      <div class="actions"><button class="btn" value="cancel">Keep it</button><button class="btn danger">Remove area</button></div>`);
    if (f) send('draw:remove', { sceneId: s.id, ids: [drawingId] });
    return;
  }
  // the caster's spell save DC, when they have a sheet
  const mine = Object.values(s.tokens).find((t) => t.owner === store.playerId && t.sheet?.spellAbility);
  const myDc = mine ? derive(cleanSheet(mine.sheet)).spellDC : null;
  const opts = { ...last, ...(myDc && !store.isGM ? { dc: myDc } : {}) };
  const html = () => `<h2>Roll saves for this area</h2>
    <p class="muted">${caught.length} caught: ${caught.map((t) => esc(t.name)).join(', ')}. Each rolls their own save; untick anyone who isn’t affected.</p>
    <label>Spell <select name="spell"><option value="">Something else (fill in below)</option>${[1, 2, 3, 0].map((lv) => `<optgroup label="${lv ? `Level ${lv}` : 'Cantrips'}">${SAVE_SPELLS.filter((sp) => sp.level === lv).map((sp) => `<option ${sp.name === opts.spell ? 'selected' : ''}>${esc(sp.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <div class="grid3">
      <label>Save <select name="save">${SAVE_ABILITIES.map((k) => `<option value="${k}" ${k === opts.save ? 'selected' : ''}>${ABILITY_NAME[k]}</option>`).join('')}</select></label>
      <label>DC <input name="dc" type="number" min="1" max="40" value="${opts.dc}" /></label>
      <label>Damage <input name="damage" value="${esc(opts.damage)}" placeholder="8d6 or blank" maxlength="40" /></label>
    </div>
    <label class="check"><input type="checkbox" name="half" ${opts.half ? 'checked' : ''}/> Half damage on a successful save</label>
    <div class="grid2">
      <label>On a failed save <select name="condition"><option value="">No condition</option>${CONDITIONS.map((c) => `<option ${c === opts.condition ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label>For how many rounds <input name="rounds" type="number" min="0" max="1000" value="${opts.rounds || ''}" placeholder="until removed" /></label>
    </div>
    <div class="area-who">${caught.map((t) => `<label class="check"><input type="checkbox" name="hit-${t.id}" checked/> ${esc(t.name)} <small class="muted">${ABILITY_NAME[opts.save].slice(0, 3)} save ${signed(saveMod(t, opts.save))}</small></label>`).join('')}</div>
    <div class="actions"><button type="button" class="btn danger" data-act="remove-area">Remove area</button><span style="flex:1"></span><button class="btn" value="cancel">Cancel</button><button class="btn primary">🎲 Roll saves</button></div>`;
  const f = await modal(html(), {
    onOpen(dlg) {
      const form = dlg.querySelector('form');
      form.querySelector('[data-act=remove-area]').addEventListener('click', () => {
        send('draw:remove', { sceneId: s.id, ids: [drawingId] });
        dlg.close();
      });
      form.addEventListener('change', (e) => {
        if (e.target.name === 'spell') {
          const sp = SPELLS.find((x) => x.name === e.target.value);
          const info = sp && spellSave(sp);
          if (info) {
            form.elements.save.value = info.save;
            form.elements.damage.value = info.damage || '';
            form.elements.half.checked = info.half;
            const cond = CONDITIONS.find((c) => new RegExp(`\\b${c}\\b`, 'i').test(sp.text));
            form.elements.condition.value = cond || '';
            form.elements.rounds.value = cond ? spellDuration(sp.text).rounds || '' : '';
          }
        }
        if (e.target.name === 'save' || e.target.name === 'spell') {
          const ab = form.elements.save.value;
          form.querySelectorAll('.area-who small').forEach((el, i) => (el.textContent = `${ABILITY_NAME[ab].slice(0, 3)} save ${signed(saveMod(caught[i], ab))}`));
        }
      });
    },
  });
  if (!f) return;
  last = { spell: f.get('spell'), save: f.get('save'), dc: Number(f.get('dc')) || 13, damage: f.get('damage').trim(), half: f.get('half') === 'on', condition: f.get('condition'), rounds: Number(f.get('rounds')) || 0 };
  const skip = caught.filter((t) => f.get(`hit-${t.id}`) !== 'on').map((t) => t.id);
  const r = await request('area:resolve', { sceneId: s.id, drawingId, ...last, name: last.spell || 'The effect', skip });
  if (r?.error) toast(r.error, 'error');
}
