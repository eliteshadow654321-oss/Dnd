// Character builder: a step-by-step way to make a character from the free SRD rules.
import { esc, modal, toast } from './util.js';
import { ABILITIES, SKILLS, abilityMod, signed } from './shared/sheet.js';
import {
  ANCESTRIES, CLASSES, BACKGROUNDS, STANDARD_ARRAY, POINT_COST, POINT_BUDGET, pointsSpent, rollScores, finalScores,
  classSkillOptions, buildCharacter, ASI_LEVELS, levelUp, slotsFor, bgBonusOk, ORIGIN_FEATS, RULES,
} from './shared/builder.js';
import { spellsFor, spellCounts, spellByName } from './shared/spells.js';

const AB = ABILITIES.map((a) => a.key);
const COLORS = ['#e8a33d', '#4fb3d9', '#9b7fe6', '#5fc77a', '#e86d6d', '#e0d15a', '#e07ac2', '#7ad1c4'];
const skillName = (k) => SKILLS.find((s) => s.key === k)?.name || k;

/** Open the builder. place(tokenData) puts the finished character on the map. */
export async function openBuilder(place, doneText = 'Open their sheet any time from their token.') {
  const ch = {
    step: 0, rules: '2014', bgBonus: {}, name: '', ancestry: '', cls: '', background: 'custom', level: 1, kit: 0,
    method: 'array', base: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }, rolled: null,
    bonusPicks: [], skills: [], extraSkills: [], expertise: [], color: COLORS[Math.floor(Math.random() * COLORS.length)],
  };
  const cls = () => CLASSES.find((c) => c.key === ch.cls);
  const anc = () => ANCESTRIES.find((a) => a.key === ch.ancestry);
  const bg = () => BACKGROUNDS.find((b) => b.key === ch.background);
  const casts = () => !!cls()?.spellAbility && spellOptions().all.length > 0;
  const STEPS = () => ['Ancestry', 'Class', 'Abilities', 'Skills', 'Gear', ...(casts() ? ['Spells'] : []), 'Review'];
  // what the class can pick at this level
  function spellOptions() {
    const c = cls();
    if (!c?.spellAbility) return { all: [], cantrips: [], spells: [], counts: { cantrips: 0, spells: 0 } };
    const maxSlot = slotsFor(c, ch.level, ch.rules).reduce((m, sl, i) => (sl.max ? i + 1 : m), 0);
    const mod = abilityMod(finalScores(ch)[c.spellAbility]);
    const counts = spellCounts(c.key, ch.level, mod);
    const cantrips = counts.cantrips ? spellsFor(c.key, 0) : [];
    const spells = maxSlot ? spellsFor(c.key, maxSlot).filter((sp) => sp.level > 0) : [];
    return { all: [...cantrips, ...spells], cantrips, spells, counts, maxSlot };
  }
  function defaultSpells() {
    const o = spellOptions();
    const c = cls();
    const has = (list) => (n) => list.some((sp) => sp.name === n);
    ch.cantripPicks = (c.cantrips || []).filter(has(o.cantrips)).slice(0, o.counts.cantrips);
    ch.spellPicks = (c.spells || []).filter(has(o.spells)).slice(0, o.counts.spells);
  }

  // suggested scores: put the best numbers where the class wants them
  const suggest = (values) => {
    const order = [...(cls()?.primary || []), ...AB.filter((k) => !(cls()?.primary || []).includes(k))];
    const sorted = [...values].sort((a, b) => b - a);
    ch.base = Object.fromEntries(order.map((k, i) => [k, sorted[i]]));
  };

  const ready = (i) => ({ Ancestry: !!ch.ancestry, Class: !!ch.cls, Abilities: abilitiesOk(), Skills: skillsOk() })[STEPS()[i]] ?? true;
  const abilitiesOk = () => (ch.method === 'points' ? pointsSpent(ch.base) <= POINT_BUDGET : true) && (!anc()?.choose || ch.bonusPicks.length === anc().choose.count) && (ch.rules !== '2024' || bgBonusOk(bg(), ch.bgBonus));
  const forRules = (x) => (x.rules || '2014') === ch.rules;
  const skillsOk = () => {
    const c = cls();
    if (!c) return false;
    return ch.skills.length === c.skillCount && (!anc()?.extraSkills || ch.extraSkills.length === anc().extraSkills) && (bg()?.key !== 'custom' || ch.bgSkills?.length === 2);
  };

  const html = () => {
    const nav = `<div class="cb-steps">${STEPS().map((s, i) => `<button type="button" class="cb-step ${i === ch.step ? 'on' : ''} ${i < ch.step && ready(i) ? 'done' : ''}" data-go="${i}" ${i > 0 && !ready(i - 1) && i > ch.step ? 'disabled' : ''}><b>${i + 1}</b>${s}</button>`).join('')}</div>`;
    const body = { Ancestry: ancestryStep, Class: classStep, Abilities: abilityStep, Skills: skillStep, Gear: gearStep, Spells: spellStep, Review: reviewStep }[STEPS()[ch.step]]();
    const last = ch.step === STEPS().length - 1;
    return `<h2>Create a character</h2>${nav}<div class="cb-body">${body}</div>
      <div class="actions"><button class="btn" value="cancel">Cancel</button><span style="flex:1"></span>
      ${ch.step ? '<button type="button" class="btn" data-go="back">Back</button>' : ''}
      ${last ? '<button class="btn primary" value="ok">Create character</button>' : `<button type="button" class="btn primary" data-go="next" ${ready(ch.step) ? '' : 'disabled'}>Next</button>`}</div>`;
  };

  const card = (key, sel, title, sub, extra = '') => `<button type="button" class="cb-card ${sel ? 'on' : ''}" data-pick="${key}"><b>${title}</b><small>${sub}</small>${extra}</button>`;

  function ancestryStep() {
    const y24 = ch.rules === '2024';
    return `<div class="seg cb-rules">${Object.entries(RULES).map(([k, l]) => `<button type="button" data-rules="${k}" class="${ch.rules === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="muted">${y24 ? 'Your character’s species: its senses, speed and special gifts. In the 2024 rules your ability score increases come from your background, on the next steps.' : 'Your character’s people. It shapes your ability scores, speed and senses.'}</p>
      <div class="cb-cards">${ANCESTRIES.filter(forRules).map((a) => card(a.key, a.key === ch.ancestry, a.name, `${y24 ? '' : `${Object.entries(a.bonus).map(([k, v]) => `${k.toUpperCase()} +${v}`).join(', ')}${a.choose ? ', +1 to two more' : ''} · `}${a.speed} ft${a.darkvision ? ` · darkvision ${a.darkvision} ft` : ''}${a.size ? ` · ${a.size}` : ''}`)).join('')}</div>
      ${anc() ? `<ul class="cb-traits">${anc().traits.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}`;
  }

  function classStep() {
    return `<p class="muted">What your character does best.</p>
      <div class="cb-cards">${CLASSES.map((c) => card(c.key, c.key === ch.cls, c.name, `${esc(c.blurb)}<br><span class="muted">d${c.hitDie} hit die · best: ${c.primary.map((k) => k.toUpperCase()).join(', ')}${c.caster !== 'none' ? ' · spells' : ''}</span>`)).join('')}</div>
      ${cls() ? `<ul class="cb-traits">${cls().features.filter(([lv]) => lv <= 2).map(([lv, n, d]) => `<li><b>${esc(n)}</b> (level ${lv}): ${esc(d)}</li>`).join('')}</ul>` : ''}`;
  }

  function abilityStep() {
    const final = finalScores(ch);
    const pool = ch.method === 'array' ? STANDARD_ARRAY : ch.method === 'roll' ? ch.rolled || [] : null;
    const spent = pointsSpent(ch.base);
    const row = (k) => {
      const a = ABILITIES.find((x) => x.key === k);
      let input;
      if (ch.method === 'points') input = `<span class="cb-pb"><button type="button" data-pb="${k}:-1" ${ch.base[k] <= 8 ? 'disabled' : ''}>−</button><b>${ch.base[k]}</b><button type="button" data-pb="${k}:1" ${ch.base[k] >= 15 || spent + (POINT_COST[ch.base[k] + 1] - POINT_COST[ch.base[k]]) > POINT_BUDGET ? 'disabled' : ''}>+</button></span>`;
      else input = `<select data-score="${k}">${pool.map((v, i) => `<option value="${i}" ${ch.slot?.[k] === i ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
      const bonus = final[k] - ch.base[k];
      return `<div class="cb-ab"><span>${a.name}${(cls()?.primary || []).includes(k) ? ' <i title="Important for your class">★</i>' : ''}</span>${input}<span class="muted">${bonus ? `+${bonus}` : ''}</span><b>${final[k]}</b><span class="cb-mod">${signed(abilityMod(final[k]))}</span></div>`;
    };
    const dupes = pool && new Set(Object.values(ch.slot || {})).size < 6;
    const b = bg();
    const bgPick = ch.rules === '2024' ? `<div class="cb-group"><b>Background</b> <select id="cb-bg">${BACKGROUNDS.filter(forRules).map((x) => `<option value="${x.key}" ${x.key === ch.background ? 'selected' : ''}>${x.name}</option>`).join('')}</select>
        <p class="muted" style="margin:4px 0">${esc(b.text)} Origin feat: <b>${esc(b.feat)}</b>, ${esc(ORIGIN_FEATS[b.feat])}</p>
        <div class="cb-bonus"><span>Raise ${b.abilities.map((k) => k.toUpperCase()).join(', ')}: +2 to one and +1 to another, or +1 to all three.</span>${b.abilities.map((k) => `<label>${k.toUpperCase()} <select data-bgbonus="${k}">${[0, 1, 2].map((v) => `<option value="${v}" ${(ch.bgBonus[k] || 0) === v ? 'selected' : ''}>+${v}</option>`).join('')}</select></label>`).join('')}
        ${bgBonusOk(b, ch.bgBonus) ? '' : '<span class="cb-warn">Pick +2/+1 or +1/+1/+1.</span>'}</div></div>` : '';
    return `${bgPick}<div class="seg" id="cb-method">${[['array', 'Standard array'], ['points', 'Point buy'], ['roll', 'Roll 4d6']].map(([k, l]) => `<button type="button" data-method="${k}" class="${ch.method === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="muted">${ch.method === 'array' ? 'Six set numbers (15, 14, 13, 12, 10, 8). We placed them for your class; swap them however you like.' : ch.method === 'points' ? `Spend ${POINT_BUDGET} points. <b>${POINT_BUDGET - spent} left.</b>` : ch.rolled ? 'Your rolls, best ones placed for your class. Swap them however you like.' : 'Roll four dice six times and keep the best three of each.'}
        ${ch.method === 'roll' ? ` <button type="button" class="btn small" data-act="roll">🎲 ${ch.rolled ? 'Roll again' : 'Roll'}</button>` : ''}</p>
      ${ch.method !== 'roll' || ch.rolled ? `<div class="cb-abs"><div class="cb-ab head"><span></span><span>Base</span><span>${ch.rules === '2024' ? 'Background' : 'Ancestry'}</span><b>Score</b><span>Mod</span></div>${AB.map(row).join('')}</div>` : ''}
      ${dupes ? '<p class="cb-warn">Each number can only be used once. Swap two to fix it.</p>' : ''}
      ${anc()?.choose ? `<div class="cb-picks"><b>${anc().name}: +1 to two abilities</b>${AB.filter((k) => !anc().choose.not.includes(k)).map((k) => `<label class="check"><input type="checkbox" data-bonus="${k}" ${ch.bonusPicks.includes(k) ? 'checked' : ''}/> ${k.toUpperCase()}</label>`).join('')}</div>` : ''}`;
  }

  function skillStep() {
    const c = cls();
    const fixed = new Set([...(anc()?.skills || []), ...(bg()?.skills || [])]);
    const options = classSkillOptions(c).filter((k) => !fixed.has(k));
    const chosen = new Set([...fixed, ...ch.skills, ...ch.extraSkills, ...(ch.bgSkills || [])]);
    const expert = c.expertise || 0;
    return `${ch.rules === '2024' ? `<p><b>Background: ${esc(bg().name)}</b> <span class="muted">(change it on the Abilities step)</span></p>` : `<label>Background <select id="cb-bg">${BACKGROUNDS.filter(forRules).map((b) => `<option value="${b.key}" ${b.key === ch.background ? 'selected' : ''}>${b.name}</option>`).join('')}</select></label>`}
      <p class="muted">${esc(bg().text)}</p>
      ${bg().key === 'custom' ? `<div class="cb-group"><b>Background skills: pick 2</b><div class="cb-skills">${SKILLS.filter((s) => !fixed.has(s.key) && !ch.skills.includes(s.key)).map((s) => `<label class="check"><input type="checkbox" data-bgskill="${s.key}" ${(ch.bgSkills || []).includes(s.key) ? 'checked' : ''}/> ${s.name}</label>`).join('')}</div></div>` : ''}
      <div class="cb-group"><b>${c.name} skills: pick ${c.skillCount}</b> <span class="muted">(${ch.skills.length} picked)</span><div class="cb-skills">${options.map((k) => `<label class="check"><input type="checkbox" data-skill="${k}" ${ch.skills.includes(k) ? 'checked' : ''} ${(ch.bgSkills || []).includes(k) ? 'disabled' : ''}/> ${skillName(k)}</label>`).join('')}</div></div>
      ${anc()?.extraSkills ? `<div class="cb-group"><b>${anc().name}: ${anc().extraSkills} more of any skill</b><div class="cb-skills">${SKILLS.filter((s) => !fixed.has(s.key) && !ch.skills.includes(s.key) && !(ch.bgSkills || []).includes(s.key)).map((s) => `<label class="check"><input type="checkbox" data-extra="${s.key}" ${ch.extraSkills.includes(s.key) ? 'checked' : ''}/> ${s.name}</label>`).join('')}</div></div>` : ''}
      ${expert ? `<div class="cb-group"><b>Expertise: double proficiency in ${expert}</b><div class="cb-skills">${[...chosen].map((k) => `<label class="check"><input type="checkbox" data-expert="${k}" ${ch.expertise.includes(k) ? 'checked' : ''}/> ${skillName(k)}</label>`).join('')}</div></div>` : ''}
      ${fixed.size ? `<p class="muted">Already yours: ${[...fixed].map(skillName).join(', ')}.</p>` : ''}`;
  }

  function gearStep() {
    const c = cls();
    return `<div class="grid2"><label>Name <input id="cb-name" maxlength="40" value="${esc(ch.name)}" placeholder="${esc(`${anc().name} ${c.name}`)}" /></label>
      <label>Level <input id="cb-level" type="number" min="1" max="20" value="${ch.level}" /></label></div>
      <div class="cb-group"><b>Starting gear</b>${c.kits.map((k, i) => `<label class="check cb-kit"><input type="radio" name="kit" data-kit="${i}" ${ch.kit === i ? 'checked' : ''}/> <span><b>${esc(k.name)}</b><br><small class="muted">${esc(k.gear)}${k.fightingStyle ? ` · Fighting style: ${k.fightingStyle}` : ''}</small></span></label>`).join('')}</div>
      <div class="cb-group"><b>Token color</b><div class="swatch-row">${COLORS.map((c) => `<button type="button" class="cb-color ${c === ch.color ? 'on' : ''}" data-color="${c}" style="background:${c}"></button>`).join('')}</div></div>
      ${ch.level > 1 && ASI_LEVELS.some((l) => l <= ch.level) ? '<p class="muted">Starting above level 1: ability score increases aren’t added automatically. Raise scores on the Abilities step if you want them.</p>' : ''}`;
  }

  function spellStep() {
    const o = spellOptions();
    if (!ch.cantripPicks) defaultSpells();
    const pick = (sp, list, kind) => `<label class="cb-spell ${list.includes(sp.name) ? 'on' : ''}"><input type="checkbox" data-${kind}="${esc(sp.name)}" ${list.includes(sp.name) ? 'checked' : ''}/>
      <span><b>${esc(sp.name)}</b> <small class="muted">${sp.level ? `${sp.level}${['st', 'nd', 'rd'][sp.level - 1] || 'th'} · ` : ''}${esc(sp.time)} · ${esc(sp.range)}</small><br><small>${esc(sp.text)}</small></span></label>`;
    const how = o.counts.how === 'prepared' ? 'Pick the spells you have ready today. You can change them after every long rest on the sheet.' : o.counts.how === 'in your spellbook' ? 'These go in your spellbook. You can add more as you find them.' : 'These are the spells you know. You learn more as you level up.';
    return `<p class="muted">${how} The suggested ones are ticked already.</p>
      ${o.cantrips.length ? `<div class="cb-group"><b>Cantrips: pick ${o.counts.cantrips}</b> <span class="muted">(${ch.cantripPicks.length} picked) · free to cast, as often as you like</span><div class="cb-spells">${o.cantrips.map((sp) => pick(sp, ch.cantripPicks, 'cantrip')).join('')}</div></div>` : ''}
      ${o.spells.length && o.counts.spells ? `<div class="cb-group"><b>Spells: pick ${o.counts.spells}</b> <span class="muted">(${ch.spellPicks.length} picked) · each cast uses a spell slot</span><div class="cb-spells">${o.spells.map((sp) => pick(sp, ch.spellPicks, 'spellpick')).join('')}</div></div>` : ''}`;
  }

  function reviewStep() {
    let t;
    try {
      t = buildCharacter(choice());
    } catch (err) {
      return `<p class="cb-warn">${esc(err.message)}</p>`;
    }
    ch.result = t;
    const s = t.sheet;
    return `<div class="cb-review">
      <div class="cb-hero"><span class="cb-dot" style="background:${ch.color}">${esc(t.name.slice(0, 2).toUpperCase())}</span><div><b>${esc(t.name)}</b><div class="muted">Level ${s.level} ${esc(s.race)} ${esc(s.cls)}</div></div></div>
      <div class="sheet-badges"><span><b>${t.ac}</b>AC</span><span><b>${t.maxHp}</b>HP</span><span><b>${t.speed}</b>ft</span><span><b>${signed(t.initMod)}</b>Init</span></div>
      <div class="cb-abs mini">${AB.map((k) => `<div><small>${k.toUpperCase()}</small><b>${s.abilities[k]}</b><span>${signed(abilityMod(s.abilities[k]))}</span></div>`).join('')}</div>
      <p><b>Skills:</b> ${Object.entries(s.skills).map(([k, v]) => `${skillName(k)}${v === 2 ? ' (expert)' : ''}`).join(', ')}</p>
      <p><b>Attacks:</b> ${t.attacks.map((a) => `${esc(a.name)} ${a.kind === 'heal' ? `heals ${a.damage}` : `${signed(a.bonus)}, ${a.damage}`}`).join(' · ')}</p>
      ${s.spellList.length ? `<p><b>Spells:</b> ${s.spellList.map((n) => `${esc(n)}${spellByName(n)?.level === 0 ? ' <small class="muted">(cantrip)</small>' : ''}`).join(', ')}</p>` : ''}
      <p class="muted">Everything is on the character sheet afterwards, where you can change it. Use “Level up” on the sheet as you go.</p></div>`;
  }

  const choice = () => ({
    ...ch, skills: ch.skills, extraSkills: [...ch.extraSkills, ...(ch.bgSkills || [])],
    ...(casts() && ch.cantripPicks ? { cantrips: ch.cantripPicks, spellPicks: ch.spellPicks } : {}),
  });

  const result = await modal(html(), {
    onOpen(dlg) {
      dlg.classList.add('wide-modal');
      dlg.addEventListener('close', () => dlg.classList.remove('wide-modal'), { once: true });
      const form = dlg.querySelector('form');
      const rerender = () => {
        form.innerHTML = html();
      };
      form.addEventListener('click', (e) => {
        const b = e.target.closest('button[type=button]');
        if (!b || b.disabled) return;
        if (b.dataset.go !== undefined) {
          const g = b.dataset.go;
          ch.step = g === 'next' ? ch.step + 1 : g === 'back' ? ch.step - 1 : Number(g);
          if (ch.step === 2 && ch.method === 'array' && !ch.placed) {
            suggest(STANDARD_ARRAY);
            ch.slot = Object.fromEntries(AB.map((k) => [k, STANDARD_ARRAY.indexOf(ch.base[k])]));
            ch.placed = true;
          }
        } else if (b.dataset.pick) {
          if (ch.step === 0) {
            ch.ancestry = b.dataset.pick;
            ch.bonusPicks = [];
            ch.extraSkills = [];
          } else {
            if (ch.cls !== b.dataset.pick) {
              ch.cantripPicks = null;
              ch.spellPicks = null;
              ch.skills = [];
              ch.expertise = [];
              ch.kit = 0;
              ch.placed = false;
            }
            ch.cls = b.dataset.pick;
          }
        } else if (b.dataset.rules) {
          if (ch.rules !== b.dataset.rules) {
            ch.rules = b.dataset.rules;
            ch.ancestry = '';
            ch.background = ch.rules === '2024' ? 'acolyte-2024' : 'custom';
            ch.bgBonus = {};
            ch.bonusPicks = [];
            ch.extraSkills = [];
            ch.bgSkills = [];
            ch.cantripPicks = null;
            ch.spellPicks = null;
          }
        } else if (b.dataset.method) {
          ch.method = b.dataset.method;
          if (ch.method === 'points') ch.base = Object.fromEntries(AB.map((k) => [k, 8]));
          if (ch.method === 'array') {
            suggest(STANDARD_ARRAY);
            ch.slot = Object.fromEntries(AB.map((k) => [k, STANDARD_ARRAY.indexOf(ch.base[k])]));
          }
          if (ch.method === 'roll' && ch.rolled) assignPool(ch.rolled);
        } else if (b.dataset.act === 'roll') {
          ch.rolled = rollScores();
          assignPool(ch.rolled);
        } else if (b.dataset.pb) {
          const [k, d] = b.dataset.pb.split(':');
          ch.base[k] = Math.max(8, Math.min(15, ch.base[k] + Number(d)));
        } else if (b.dataset.color) ch.color = b.dataset.color;
        else return;
        rerender();
      });
      // a pool of six numbers: each ability points at one of them
      function assignPool(values) {
        suggest(values);
        const used = new Set();
        ch.slot = Object.fromEntries(AB.map((k) => {
          const i = values.findIndex((v, j) => v === ch.base[k] && !used.has(j));
          used.add(i);
          return [k, i];
        }));
      }
      form.addEventListener('change', (e) => {
        const t = e.target;
        const toggle = (list, key, max) => {
          const has = list.includes(key);
          if (has) list.splice(list.indexOf(key), 1);
          else if (list.length < max) list.push(key);
          else t.checked = false;
        };
        if (t.dataset.score) {
          const pool = ch.method === 'array' ? STANDARD_ARRAY : ch.rolled;
          const k = t.dataset.score;
          const i = Number(t.value);
          // swap with whoever had that number
          const other = AB.find((x) => x !== k && ch.slot[x] === i);
          if (other) ch.slot[other] = ch.slot[k];
          ch.slot[k] = i;
          for (const x of AB) ch.base[x] = pool[ch.slot[x]];
        } else if (t.dataset.bonus) toggle(ch.bonusPicks, t.dataset.bonus, anc().choose.count);
        else if (t.dataset.skill) toggle(ch.skills, t.dataset.skill, cls().skillCount);
        else if (t.dataset.extra) toggle(ch.extraSkills, t.dataset.extra, anc().extraSkills);
        else if (t.dataset.bgskill) toggle((ch.bgSkills ||= []), t.dataset.bgskill, 2);
        else if (t.dataset.expert) toggle(ch.expertise, t.dataset.expert, cls().expertise || 0);
        else if (t.dataset.kit) ch.kit = Number(t.dataset.kit);
        else if (t.dataset.bgbonus) ch.bgBonus = { ...ch.bgBonus, [t.dataset.bgbonus]: Number(t.value) };
        else if (t.dataset.cantrip) toggle(ch.cantripPicks, t.dataset.cantrip, spellOptions().counts.cantrips);
        else if (t.dataset.spellpick) toggle(ch.spellPicks, t.dataset.spellpick, spellOptions().counts.spells);
        else if (t.id === 'cb-bg') {
          ch.background = t.value;
          ch.bgSkills = [];
          ch.bgBonus = {};
        } else if (t.id === 'cb-name') {
          ch.name = t.value;
          return;
        } else if (t.id === 'cb-level') {
          ch.level = Math.max(1, Math.min(20, Number(t.value) || 1));
          ch.cantripPicks = null; // counts change with level: suggest again
          ch.spellPicks = null;
        }
        else return;
        rerender();
      });
      form.addEventListener('input', (e) => {
        if (e.target.id === 'cb-name') ch.name = e.target.value;
      });
    },
  });
  if (!result || !ch.result) return;
  place({ ...ch.result, color: ch.color });
  toast(`${ch.result.name} is ready. ${doneText}`, 'good');
}

/** Level-up dialog from the character sheet. Returns the token patch, or null. */
export async function openLevelUp(token) {
  const next = (token.sheet?.level || 1) + 1;
  const needsAsi = ASI_LEVELS.includes(next);
  let preview;
  try {
    preview = needsAsi ? null : levelUp(token);
  } catch (err) {
    toast(err.message, 'error');
    return null;
  }
  const f = await modal(`<h2>Level up to ${next}</h2>
    ${needsAsi ? `<p>At level ${next} you get an <b>Ability Score Improvement</b>: +2 to one ability, or +1 to two.</p>
      <div class="cb-asi">${AB.map((k) => `<label>${k.toUpperCase()} <small class="muted">${token.sheet.abilities[k]}</small><select name="asi-${k}"><option value="0">+0</option><option value="1">+1</option><option value="2">+2</option></select></label>`).join('')}</div>` : ''}
    ${preview ? `<ul class="cb-traits">${preview.changes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
    <p class="muted">Hit points go up by the average for your class. Spell choices are yours to update on the sheet.</p>
    <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary">Level up</button></div>`);
  if (!f) return null;
  const asi = {};
  if (needsAsi) for (const k of AB) if (Number(f.get(`asi-${k}`))) asi[k] = Number(f.get(`asi-${k}`));
  try {
    const r = levelUp(token, asi);
    toast(`Level ${r.level}! ${r.changes.join(', ')}`, 'good');
    return r.patch;
  } catch (err) {
    toast(err.message, 'error');
    return null;
  }
}

