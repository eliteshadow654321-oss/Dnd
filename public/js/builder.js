// Character builder: a step-by-step way to make a character from the free SRD rules.
import { esc, modal, toast } from './util.js';
import { ABILITIES, BIO, SKILLS, abilityMod, derive, signed } from './shared/sheet.js';
import {
  ANCESTRIES, CLASSES, BACKGROUNDS, STANDARD_ARRAY, POINT_COST, POINT_BUDGET, pointsSpent, rollScores, finalScores,
  classSkillOptions, buildCharacter, asiLevels, subclassLevel, levelUp, slotsFor, bgBonusOk, ORIGIN_FEATS, RULES,
  START_GOLD, asiCount, choiceParts, classParts, expertCount, meetsNeeds, needsText, nextLevel,
} from './shared/builder.js';
import { SUBCLASSES, SOURCES, defaultSubclass, findSubclass } from './shared/subclasses.js';
import { emblem, classColor } from './emblems.js';
import { FEATS, findFeat, FEAT_WIKI } from './shared/feats.js';
import { GROUPS, ITEMS, gearStats, itemName, price, trained, training } from './shared/gear.js';
import { names } from './shared/tables.js';
import { arcana, spellsFor, spellCounts, spellByName, suggestSpells } from './shared/spells.js';

const AB = ABILITIES.map((a) => a.key);
const COLORS = ['#e8a33d', '#4fb3d9', '#9b7fe6', '#5fc77a', '#e86d6d', '#e0d15a', '#e07ac2', '#7ad1c4'];
const skillName = (k) => SKILLS.find((s) => s.key === k)?.name || k;

const pick1 = (list) => list[Math.floor(Math.random() * list.length)];
const randomName = () => pick1(names('people')).replace(/\s*\(.*\)$/, '');

// ---- help for people who have never made a character
const CLASS_HELP = {
  artificer: { easy: 3 }, barbarian: { easy: 1 }, bard: { easy: 2 },
  cleric: { easy: 2 }, druid: { easy: 3 }, fighter: { easy: 1 },
  monk: { easy: 2 }, paladin: { easy: 2 }, ranger: { easy: 2 },
  rogue: { easy: 1 }, sorcerer: { easy: 2 }, warlock: { easy: 2 }, wizard: { easy: 3 },
};
const EASY = { 1: 'Great first character', 2: 'A little to learn', 3: 'More to keep track of' };
const GOOD_SKILLS = {
  artificer: ['arcana', 'investigation'], barbarian: ['athletics', 'perception'], bard: ['persuasion', 'performance', 'deception'], cleric: ['insight', 'medicine'], druid: ['nature', 'perception'],
  fighter: ['athletics', 'perception'], monk: ['acrobatics', 'stealth'], paladin: ['athletics', 'persuasion'], ranger: ['perception', 'stealth', 'survival'], rogue: ['stealth', 'sleight', 'perception', 'acrobatics'],
  sorcerer: ['arcana', 'persuasion'], warlock: ['arcana', 'deception'], wizard: ['arcana', 'investigation'],
};
const ANY_SKILLS = ['perception', 'insight', 'persuasion', 'athletics', 'stealth', 'investigation', 'survival'];
const ABILITY_HELP = {
  str: 'Hitting hard, lifting, climbing', dex: 'Quick hands, dodging, bows and sneaking', con: 'Toughness. More hit points',
  int: 'Book smarts, remembering, investigating', wis: 'Noticing things, instinct, willpower', cha: 'Charm, confidence, talking your way through',
};
const SKILL_HELP = {
  acrobatics: 'balance, tumble', animal: 'calm animals', arcana: 'know magic', athletics: 'climb, jump, wrestle', deception: 'lie well', history: 'know the past', insight: 'spot a lie', intimidation: 'scare people',
  investigation: 'find clues', medicine: 'treat wounds', nature: 'know plants and beasts', perception: 'notice things', performance: 'sing, act, play', persuasion: 'win people over', religion: 'know gods and rites', sleight: 'pick pockets', stealth: 'sneak', survival: 'track, hunt, camp',
};
// a few ready answers for people who don't know what to write
const IDEAS = {
  personality: ['I crack jokes at the worst possible time.', 'I plan everything twice and still worry.', 'I trust people too quickly, and I’d rather stay that way.', 'I collect odd little things and have a story for each.', 'I say very little, so people listen when I do.', 'I can’t walk past someone who needs help.', 'I’m always hungry and always polite about it.', 'I ask questions nobody else will ask.'],
  ideal: ['Freedom. Nobody should be owned or caged.', 'Kindness. The world has enough cruelty in it.', 'Knowledge. Every locked door hides an answer.', 'Glory. They’ll sing about me one day.', 'Fairness. The rules should be the same for everyone.', 'Adventure. I’d rather burn out than rust.'],
  bond: ['My little sister believes I’m already a hero. I can’t let her down.', 'Someone saved my life and I never learned their name.', 'I carry a letter I promised to deliver.', 'My home burned, and I’m going to find out why.', 'I owe everything to the person who taught me.', 'This party is the first family I’ve had.'],
  flaw: ['I can’t resist a bet.', 'I never admit when I’m lost.', 'I’m scared of deep water and hide it badly.', 'I hold a grudge for years.', 'If something is shiny, I touch it.', 'I tell small lies even when the truth is easier.'],
  look: ['A scar through one eyebrow and a crooked grin.', 'Always a little too neat for the road.', 'Tall, windblown, with ink on every finger.', 'Bright eyes, a patched cloak and muddy boots.', 'Silver rings, a long braid and a slow, careful walk.'],
};
const ALIGNMENTS = ['Lawful Good', 'Neutral Good', 'Chaotic Good', 'Lawful Neutral', 'Neutral', 'Chaotic Neutral', 'Lawful Evil', 'Neutral Evil', 'Chaotic Evil'];

/** A picture shrunk to a small square, so it fits in the browser's storage. */
export async function shrinkPortrait(file) {
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) throw new Error('That file isn’t a picture this browser can open.');
  const side = Math.min(img.width, img.height);
  const c = document.createElement('canvas');
  c.width = c.height = 320;
  c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 4, side, side, 0, 0, 320, 320); // faces sit near the top
  return c.toDataURL('image/jpeg', 0.85);
}

const skillHelp = (k) => SKILL_HELP[k] || SKILL_HELP[Object.keys(SKILL_HELP).find((x) => k.toLowerCase().startsWith(x))] || '';

/** A finished level-one hero from as little as nothing: random picks fill in whatever is missing. */
export function quickHero({ cls, ancestry, background, name, rules = '2014' } = {}) {
  const c = CLASSES.find((x) => x.key === cls) || pick1(CLASSES);
  const a = ANCESTRIES.find((x) => x.key === ancestry) || pick1(ANCESTRIES.filter((x) => (x.rules || '2014') === rules && !x.book));
  const b = BACKGROUNDS.find((x) => x.key === background) || pick1(BACKGROUNDS.filter((x) => (x.rules || '2014') === rules && !x.book));
  const order = [...c.primary, ...AB.filter((k) => !c.primary.includes(k)).sort((x, y) => (y === 'con') - (x === 'con'))];
  const base = Object.fromEntries(order.map((k, i) => [k, STANDARD_ARRAY[i]]));
  const have = new Set([...(a.skills || []), ...(b.skills || [])]);
  const take = (from, n) => {
    const got = from.filter((k) => !have.has(k)).sort(() => Math.random() - 0.5).slice(0, n);
    got.forEach((k) => have.add(k));
    return got;
  };
  const skills = take(classSkillOptions(c), c.skillCount);
  const any = SKILLS.map((x) => x.key);
  const extraSkills = [...take(any, a.extraSkills || 0), ...take(any, b.key === 'custom' ? 2 : 0)];
  const boost = rules === '2024' ? [...b.abilities].sort((x, y) => order.indexOf(x) - order.indexOf(y)) : [];
  return buildCharacter({
    rules, flex: order.slice(0, 2), cls: c.key, ancestry: a.key, background: b.key, base, level: 1, kit: 0, name: name || randomName(), skills, extraSkills,
    expertise: skills.slice(0, c.expertise || 0), bonusPicks: a.choose ? order.filter((k) => !a.choose.not.includes(k)).slice(0, a.choose.count) : [],
    bgBonus: rules === '2024' ? { [boost[0]]: 2, [boost[1]]: 1 } : {},
  });
}

/** Run the step-by-step builder inside a page element. onDone(tokenData) gets the finished character. */
export function mountBuilder(root, { preset = {}, state = null, onDone, onCancel }) {
  const start = CLASSES.find((c) => c.key === preset.cls);
  const planned = start && findSubclass(start.key, preset.subclass);
  const ch = {
    step: 0, seen: 0, rules: '2014', bgBonus: {}, name: '', ancestry: '', cls: start?.key || '', subclass: planned?.key || '', background: 'custom', level: planned ? subclassLevel(start) : 1, kit: 0,
    method: 'array', base: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }, rolled: null,
    flex: [], boosts: {}, bio: {}, portrait: '', extra: [], feats: [], style: '', shop: false, cart: {}, gold: null, shelf: GROUPS[0],
    bonusPicks: [], skills: [], extraSkills: [], expertise: [], color: COLORS[Math.floor(Math.random() * COLORS.length)],
  };
  if (state) Object.assign(ch, structuredClone(state), { step: 0, seen: 99 });
  const cls = () => CLASSES.find((c) => c.key === ch.cls);
  const anc = () => ANCESTRIES.find((a) => a.key === ch.ancestry);
  const bg = () => BACKGROUNDS.find((b) => b.key === ch.background);
  // every class taken, first class first; hold is where that class keeps its spell picks
  const parts = () => (cls() ? choiceParts(ch).map((p, i) => ({ ...p, hold: i ? ch.extra[i - 1] : ch })) : []);
  const totalLevel = () => parts().reduce((n, p) => n + p.lv, 0);
  const casters = () => parts().filter((p) => p.cls.spellAbility && spellOptions(p).all.length);
  const casts = () => casters().length > 0;
  const STEPS = () => ['Class', 'Background', 'Species', 'Abilities', 'Equipment', ...(casts() ? ['Spells'] : []), 'Details', 'Review'];
  // what one class can pick at its level
  function spellOptions({ cls: c, lv }) {
    if (!c?.spellAbility) return { all: [], cantrips: [], spells: [], counts: { cantrips: 0, spells: 0 } };
    const maxSlot = slotsFor(c, lv, ch.rules).reduce((m, sl, i) => (sl.max ? i + 1 : m), 0);
    const mod = abilityMod(finalScores(ch)[c.spellAbility]);
    const counts = spellCounts(c.key, lv, mod);
    const cantrips = counts.cantrips ? spellsFor(c.key, 0) : [];
    if (c.caster === 'pact') counts.spells += arcana(lv);
    const spells = maxSlot ? spellsFor(c.key, maxSlot).filter((sp) => sp.level > 0) : [];
    return { all: [...cantrips, ...spells], cantrips, spells, counts, maxSlot };
  }
  function defaultSpells(p) {
    const o = spellOptions(p);
    const { cls: c, lv, hold } = p;
    const has = (list) => (n) => list.some((sp) => sp.name === n);
    hold.cantripPicks = [...new Set([...(c.cantrips || []).filter(has(o.cantrips)), ...o.cantrips.filter((sp) => sp.roll).map((sp) => sp.name), ...o.cantrips.map((sp) => sp.name)])].slice(0, o.counts.cantrips);
    hold.spellPicks = c.caster === 'pact'
      ? [...suggestSpells(c.key, Math.min(5, o.maxSlot), o.counts.spells - arcana(lv), c.spells), ...suggestSpells(c.key, 9, 999, []).map(spellByName).filter((sp, i, l) => sp.level > 5 && sp.level <= o.maxSlot && l.findIndex((x) => x.level === sp.level) === i).map((sp) => sp.name)]
      : suggestSpells(c.key, o.maxSlot || 0, o.counts.spells, c.spells);
  }
  const clearSpells = () => [ch, ...ch.extra].forEach((h) => {
    h.cantripPicks = null;
    h.spellPicks = null;
  });

  // suggested scores: put the best numbers where the class wants them
  const suggest = (values) => {
    const wants = [...new Set([...(cls()?.primary || []).slice(0, 1), ...ch.extra.map((e) => CLASSES.find((c) => c.key === e.cls).primary[0]), ...(cls()?.primary || [])])];
    const order = [...wants, ...AB.filter((k) => !wants.includes(k))];
    const sorted = [...values].sort((a, b) => b - a);
    ch.base = Object.fromEntries(order.map((k, i) => [k, sorted[i]]));
  };

  const ready = (i) => ({ Class: !!ch.cls && (ch.level < subclassLevel(cls(), ch.rules) || !!ch.subclass), Species: !!ch.ancestry && (!anc().extraSkills || ch.extraSkills.length === anc().extraSkills), Background: skillsOk(), Abilities: abilitiesOk(), Equipment: !ch.shop || spent() <= goldNow() + 0.001 })[STEPS()[i]] ?? true;
  const abilitiesOk = () => (ch.method !== 'roll' || !!ch.rolled) && boostUsed() === boostTotal() && (ch.method === 'points' ? pointsSpent(ch.base) <= POINT_BUDGET : true) && (!anc()?.choose || ch.bonusPicks.length === anc().choose.count) && (ch.rules !== '2024' || bgBonusOk(bg(), ch.bgBonus));
  const forRules = (x) => (x.rules || '2014') === ch.rules;
  const skillsOk = () => {
    const c = cls();
    if (!c) return false;
    return ch.skills.length === c.skillCount && (bg()?.key !== 'custom' || ch.bgSkills?.length === 2);
  };

  // points from Ability Score Improvements, when starting above level 1
  const boostTotal = () => 2 * Math.max(0, asiCount(parts()) - ch.feats.length);
  const boostUsed = () => Object.values(ch.boosts).reduce((a, b) => a + b, 0);
  function placeBoosts() {
    ch.boosts = {};
    const order = [...new Set([...cls().primary, 'con', 'dex', 'wis', 'cha', 'str', 'int'])];
    let left = boostTotal();
    for (const k of order) {
      const add = Math.min(left, 20 - finalScores(ch)[k]);
      if (add > 0) ch.boosts[k] = add;
      left -= Math.max(0, add);
    }
  }

  // fill every gap with a sensible pick, so a beginner can press Next all the way through
  function fillIn() {
    const c = cls();
    if (!c) return;
    for (const h of [{ hold: ch, c }, ...ch.extra.map((x) => ({ hold: x, c: CLASSES.find((k) => k.key === x.cls) }))]) {
      if (h.hold.level < subclassLevel(h.c, ch.rules)) h.hold.subclass = '';
      else h.hold.subclass ||= (defaultSubclass(h.c.key) || SUBCLASSES[h.c.key][0]).key;
    }
    ch.feats.length = Math.min(ch.feats.length, asiCount(parts()));
    const top = (list, max, from, bad) => {
      const out = list.filter((k) => from.includes(k) && !bad.has(k)).slice(0, max);
      for (const k of from) if (out.length < max && !bad.has(k) && !out.includes(k)) out.push(k);
      return out;
    };
    const any = [...new Set([...GOOD_SKILLS[c.key], ...ANY_SKILLS, ...SKILLS.map((x) => x.key)])];
    const fixed = new Set([...(anc()?.skills || []), ...(bg()?.skills || [])]);
    const can = classSkillOptions(c);
    ch.skills = top(ch.skills, c.skillCount, [...new Set([...GOOD_SKILLS[c.key].filter((k) => can.includes(k)), ...can])], fixed);
    ch.bgSkills = bg()?.key === 'custom' ? top(ch.bgSkills || [], 2, any, new Set([...fixed, ...ch.skills])) : [];
    ch.extraSkills = top(ch.extraSkills, anc()?.extraSkills || 0, any, new Set([...fixed, ...ch.skills, ...ch.bgSkills]));
    ch.expertise = top(ch.expertise, expertCount(parts()), [...new Set([...ch.skills, ...fixed, ...ch.bgSkills, ...ch.extraSkills])], new Set());
    const order = [...c.primary, 'con', 'dex', 'wis', 'cha', 'str', 'int'];
    if ((anc()?.flex || anc()?.flexTwo) && !ch.flex.length) ch.flex = [...new Set(order)].slice(0, 2);
    ch.bonusPicks = anc()?.choose ? top(ch.bonusPicks, anc().choose.count, [...new Set(order)], new Set(anc().choose.not)) : [];
    if (ch.rules === '2024' && !bgBonusOk(bg(), ch.bgBonus)) {
      const [x, y] = [...bg().abilities].sort((p, q) => order.indexOf(p) - order.indexOf(q));
      ch.bgBonus = { [x]: 2, [y]: 1 };
    }
    if (ch.placed && boostUsed() !== boostTotal()) placeBoosts();
  }
  const suits = (x) => (ch.rules === '2024' ? x.abilities?.some((k) => cls()?.primary.includes(k)) : (x.skills || []).some((k) => GOOD_SKILLS[ch.cls]?.includes(k)));
  const speciesSuits = (x) => ch.rules !== '2024' && (x.flex || x.flexTwo || !!cls()?.primary.some((k) => x.bonus?.[k]));
  const goodBackground = () => {
    const list = BACKGROUNDS.filter(forRules);
    return (list.find((x) => suits(x) && !x.book) || list.find(suits) || list[0]).key;
  };

  const LEAD = {
    Class: ['Choose a class', 'Your class is your job on the team: how you fight, and whether you use magic. It’s the biggest choice you’ll make.', 'New to this? The ones marked “Great first character” are the easiest to play.'],
    Background: ['Choose a background', 'What did you do before you became an adventurer? It gives you a couple of skills and a story.', 'We’ve already picked one that suits your class, and good skills to go with it. Happy with them? Just press Next.'],
    Species: ['Choose a species', 'Who are your people? This changes how you look, how fast you are, and a few special gifts.', 'You can’t get this wrong. Pick whoever you’d enjoy playing. The ones marked “Good match” give a small boost to your class.'],
    Abilities: ['Set your abilities', 'Six numbers say what you’re naturally good at. Higher is better, and 10 is average.', 'We’ve put your best numbers where your class needs them (look for the ★). You can leave them exactly as they are.'],
    Equipment: ['Choose your equipment', 'What you’re carrying when the story starts.', 'It’s all good gear for your class, so go with what sounds like your hero. Then choose a color for your token on the map.'],
    Spells: ['Choose your spells', 'Cantrips are small magic you can use all day. Bigger spells use up a slot, and you get those back when you rest.', 'We’ve ticked good starter spells for you. Keep them, or swap any you like. Spells with a “Full rules” link come from other books, and the line here is a short reminder.'],
    Details: ['Who are they?', 'A picture, a personality and a past. This is the part people remember.', 'All of it is optional. Stuck? Press a die for an idea, or fill in just one and come back later.'],
    Review: ['Your finished character', 'All your choices added up. You can still change anything later.', ''],
  };
  const need = (step) => ({
    Class: 'Choose a class to go on',
    Background: 'Finish picking your skills',
    Species: ch.ancestry ? 'Pick your extra skills' : 'Choose a species to go on',
    Equipment: 'You’ve spent more than you have',
    Abilities: ch.method === 'roll' && !ch.rolled ? 'Roll your scores first' : 'Finish your ability bonuses',
  })[step] || '';
  const html = () => {
    const steps = STEPS();
    const name = steps[ch.step];
    const reach = steps.findIndex((_, i) => !ready(i));
    const nav = steps.map((x, i) => `<button type="button" class="bx-step ${i === ch.step ? 'on' : ''} ${i !== ch.step && ready(i) && i <= ch.seen ? 'done' : ''}" data-go="${i}" ${reach >= 0 && i > reach ? 'disabled' : ''}><b>${i + 1}</b><span>${x}</span></button>`).join('');
    const body = { Species: ancestryStep, Class: classStep, Abilities: abilityStep, Background: skillStep, Equipment: gearStep, Spells: spellStep, Details: detailStep, Review: reviewStep }[name]();
    const last = ch.step === steps.length - 1;
    return `<nav class="bx-steps" aria-label="Steps">${nav}</nav>
      <div class="bx-main"><header><h1>${LEAD[name][0]}</h1><p>${LEAD[name][1]}</p>${LEAD[name][2] ? `<div class="bx-tip"><span>${LEAD[name][2]}</span>${['Spells', 'Details'].includes(name) ? '' : '<button type="button" class="btn small" data-act="forme">🎲 Pick for me</button>'}</div>` : ''}</header><div class="bx-body">${body}</div></div>
      <aside class="bx-side">${sideHtml()}</aside>
      <footer class="bx-foot"><button type="button" class="btn" data-act="quit">${ch.step ? 'Quit' : 'Cancel'}</button><span>${ready(ch.step) ? '' : need(name)}</span>
      ${ch.step ? '<button type="button" class="btn" data-go="back">Back</button>' : ''}
      ${last ? '<button type="button" class="btn primary" data-act="finish">' + (state ? 'Save changes' : 'Create character') + '</button>' : `<button type="button" class="btn primary" data-go="next" ${ready(ch.step) ? '' : 'disabled'}>Next: ${steps[ch.step + 1]}</button>`}</footer>`;
  };
  const sideStats = () => {
    if (!cls() || !anc()) return '';
    try {
      const t = buildCharacter(choice());
      return `<div class="bx-stats"><span><b>${t.maxHp}</b>Hit points</span><span><b>${t.ac}</b>Armor</span><span><b>${t.speed}</b>Speed</span><span><b>${signed(t.initMod)}</b>Initiative</span></div>
        <div class="bx-abs">${AB.map((k) => `<span><small>${k.toUpperCase()}</small><b>${signed(abilityMod(t.sheet.abilities[k]))}</b>${t.sheet.abilities[k]}</span>`).join('')}</div>`;
    } catch {
      return '';
    }
  };
  // your hero so far, always in view
  function sideHtml() {
    const c = cls();
    const sub = c && ch.level >= subclassLevel(c, ch.rules) ? findSubclass(c.key, ch.subclass) : null;
    return `<div class="bx-portrait" style="--c:${c ? classColor(c.key) : '#5b4430'};--t:${ch.color}">${ch.portrait ? `<img src="${ch.portrait}" alt="" />` : c ? emblem(c.key) : '<span class="emblem"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-6 4-8 8-8s7 2 8 8"/></svg></span>'}</div>
      <div class="bx-name"><input id="cb-name" maxlength="40" value="${esc(ch.name)}" placeholder="Name your hero" aria-label="Name" /><button type="button" class="icon-btn" data-act="name" title="Suggest a name">🎲</button></div>
      <p class="bx-line">${[`Level ${totalLevel() || ch.level}`, anc()?.name, ch.extra.length ? parts().map((p) => `${p.cls.name} ${p.lv}`).join(' / ') : c?.name].filter(Boolean).map(esc).join(' ')}${sub ? `<br>${esc(sub.name)}` : ''}</p>${sideStats()}`;
  }

  const card = (key, sel, title, sub, extra = '') => `<button type="button" class="cb-card ${sel ? 'on' : ''}" data-pick="${key}"><b>${title}</b><small>${sub}</small>${extra}</button>`;

  // the simple choices up front, everything from other books folded away underneath, with one search box for all of it
  function shelves(all, chosen, what, draw) {
    const q = (ch.pickQuery || '').trim().toLowerCase();
    const books = all.filter((x) => x.book);
    const search = books.length ? `<input type="search" id="cb-pick-q" placeholder="Search all ${all.length} ${what}" value="${esc(ch.pickQuery || '')}" aria-label="Search ${what}" />` : '';
    if (q) {
      const hits = all.filter((x) => `${x.name} ${x.text || ''} ${(x.traits || []).join(' ')}`.toLowerCase().includes(q));
      return `${search}<div class="cb-cards">${hits.map(draw).join('') || '<p class="muted">Nothing by that name.</p>'}</div>`;
    }
    const groups = [...new Set(books.map((x) => x.group || 'From the books'))];
    return `${search}<div class="cb-cards">${all.filter((x) => !x.book).map(draw).join('')}</div>
      ${groups.map((g) => {
        const list = books.filter((x) => (x.group || 'From the books') === g);
        return `<details class="bx-more" data-group="${g}" ${(ch.opened || []).includes(g) || list.some((x) => x.key === chosen) ? 'open' : ''}><summary>${groups.length > 1 ? `More: ${g.toLowerCase()}` : g} <small class="muted">${list.length}</small></summary><div class="cb-cards">${list.map(draw).join('')}</div></details>`;
      }).join('')}`;
  }

  function ancestryStep() {
    const y24 = ch.rules === '2024';
    return `${y24 ? '<p class="muted">In the 2024 rules your ability score increases come from your background instead.</p>' : ''}
      ${shelves(ANCESTRIES.filter(forRules), ch.ancestry, 'species', (a) => card(a.key, a.key === ch.ancestry, a.name, `${y24 ? '' : `${a.flex ? '+2 and +1, you choose' : a.flexTwo ? '+2, you choose' : Object.entries(a.bonus).map(([k, v]) => `${k.toUpperCase()} +${v}`).join(', ')}${a.choose ? `, +1 to ${a.choose.count > 1 ? 'two' : 'one'} more` : ''} · `}${a.speed} ft${a.darkvision ? ` · darkvision ${a.darkvision} ft` : ''}${a.size ? ` · ${a.size}` : ''}`, speciesSuits(a) ? '<small class="good-tag">Good match</small>' : ''))}
      ${anc()?.flex || anc()?.flexTwo ? `<div class="cb-group"><b>${anc().name}: choose what gets stronger</b><div class="bx-tools">${(anc().flex ? [2, 1] : [2]).map((v, i) => `<label>+${v} <select data-flex="${i}">${ABILITIES.map((x) => `<option value="${x.key}" ${x.key === ch.flex[i] ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label>`).join('')}</div></div>` : ''}
      ${extraSkillsHtml()}
      ${anc() ? `<ul class="cb-traits">${anc().traits.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>${anc().book ? `<p class="muted">These are short reminders. The full rules are in the book, or on the <a href="https://dnd5e.wikidot.com/lineage" target="_blank" rel="noopener">5e wiki</a>.</p>` : ''}` : ''}`;
  }

  // species that let you pick extra skills
  function extraSkillsHtml() {
    const a = anc();
    if (!a?.extraSkills) return '';
    const taken = new Set([...(a.skills || []), ...(bg()?.skills || []), ...ch.skills, ...(ch.bgSkills || [])]);
    return `<div class="cb-group"><b>${a.name}: ${a.extraSkills} more of any skill</b><div class="cb-skills">${SKILLS.filter((s) => !taken.has(s.key)).map((s) => skillBox('extra', s.key, ch.extraSkills.includes(s.key))).join('')}</div></div>`;
  }
  const skillBox = (kind, k, on, off) => `<label class="check"><input type="checkbox" data-${kind}="${k}" ${on ? 'checked' : ''} ${off ? 'disabled' : ''}/> <span>${skillName(k)} <small class="muted">${skillHelp(k)}</small></span></label>`;

  function classStep() {
    const c = cls();
    const at = c && subclassLevel(c, ch.rules);
    return `<div class="bx-tools"><label>${ch.extra.length ? `${c.name} level` : 'Level'} <input id="cb-level" type="number" min="1" max="20" value="${ch.level}" /></label>
        <div class="seg">${Object.entries(RULES).map(([k]) => `<button type="button" data-rules="${k}" class="${ch.rules === k ? 'on' : ''}" title="${RULES[k]}">${k} rules</button>`).join('')}</div>
        </div>
      <div class="bx-classes">${CLASSES.map((x) => `<button type="button" class="bx-class ${x.key === ch.cls ? 'on' : ''}" data-pick="${x.key}" style="--c:${classColor(x.key)}">${emblem(x.key)}<b>${x.name}</b><small>${esc(x.blurb)}</small><em class="easy e${CLASS_HELP[x.key].easy}">${EASY[CLASS_HELP[x.key].easy]}</em></button>`).join('')}</div>
      ${c ? `<section class="bx-detail"><h2>${c.name}</h2><p class="muted">d${c.hitDie} hit die · best with ${c.primary.map((k) => ABILITIES.find((x) => x.key === k).name).join(' and ')}${c.caster !== 'none' ? ' · casts spells' : ''} · <a href="/classes#${c.key}" target="_blank" rel="noopener">See every level</a></p>
        <ul class="cb-traits">${c.features.filter(([lv]) => lv <= Math.max(2, ch.level)).map(([lv, n, d]) => `<li><b>${esc(n)}</b> (level ${lv}): ${esc(d)}</li>`).join('')}</ul>
        ${ch.level < at ? `<p class="bx-note">You’ll choose one of ${SUBCLASSES[c.key].length} subclasses when you reach level ${at}. Starting higher? Raise the level above.</p>`
          : `<h3>Choose a subclass</h3><div class="bx-subs">${SUBCLASSES[c.key].map((x) => `<button type="button" class="cb-card ${x.key === ch.subclass ? 'on' : ''}" data-sub="${x.key}"><b>${esc(x.name)}</b><small>${esc(x.text)}</small><small class="src-line">${esc(SOURCES[x.source])}</small></button>`).join('')}</div>
          ${ch.subclass ? `<ul class="cb-traits">${findSubclass(c.key, ch.subclass).features.map(([lv, n, d]) => `<li><b>${esc(n)}</b> (level ${lv})${d ? `: ${esc(d)}` : ''}</li>`).join('')}</ul>` : ''}`}</section>${multiHtml()}` : ''}`;
  }

  // a second or third class
  function multiHtml() {
    const left = 20 - totalLevel();
    const free = CLASSES.filter((x) => x.key !== ch.cls && !ch.extra.some((e) => e.cls === x.key));
    return `<section class="bx-detail"><h2>Mix in another class</h2><p class="muted">${ch.extra.length ? `Level ${totalLevel()} in all. Their levels, hit points, spell slots and training are added up for you.` : 'Optional, and best left for later if you’re new. You split your levels between two or three classes.'}</p>
      ${ch.extra.map((e, i) => {
        const x = CLASSES.find((k) => k.key === e.cls);
        const at = subclassLevel(x, ch.rules);
        const skills = { bard: SKILLS.map((k) => k.key), ranger: classSkillOptions(x), rogue: classSkillOptions(x) }[x.key];
        return `<div class="bx-extra" style="--c:${classColor(x.key)}">${emblem(x.key)}<b>${x.name}</b>
          <label>Level <input type="number" min="1" max="${e.level + left}" value="${e.level}" data-xlevel="${i}" /></label>
          ${e.level >= at ? `<label>Subclass <select data-xsub="${i}">${SUBCLASSES[x.key].map((k) => `<option value="${k.key}" ${k.key === e.subclass ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label>` : `<span class="muted">Subclass at level ${at}</span>`}
          ${skills ? `<label>Skill <select data-xskill="${i}">${skills.map((k) => `<option value="${k}" ${k === e.skill ? 'selected' : ''}>${skillName(k)}</option>`).join('')}</select></label>` : ''}
          <button type="button" class="icon-btn" data-xdel="${i}" title="Remove ${x.name}">×</button></div>`;
      }).join('')}
      ${ch.extra.length < 2 && left > 0 ? `<select id="cb-addclass" aria-label="Add a class"><option value="">Add a class…</option>${free.map((x) => `<option value="${x.key}">${x.name} (needs 13 ${needsText(x.key)})</option>`).join('')}</select>` : ''}</section>`;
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
      return `<div class="cb-ab"><span>${a.name}${(cls()?.primary || []).includes(k) ? ' <i title="Important for your class">★</i>' : ''}<small class="muted">${ABILITY_HELP[k]}</small></span>${input}<span class="muted">${bonus ? `+${bonus}` : ''}</span><b>${final[k]}</b><span class="cb-mod">${signed(abilityMod(final[k]))}</span></div>`;
    };
    const dupes = pool && new Set(Object.values(ch.slot || {})).size < 6;
    const b = bg();
    const bgPick = ch.rules === '2024' ? `<div class="cb-group"><b>From your background: ${esc(b.name)}</b>
        <div class="cb-bonus"><span>Raise ${b.abilities.map((k) => k.toUpperCase()).join(', ')}: +2 to one and +1 to another, or +1 to all three.</span>${b.abilities.map((k) => `<label>${k.toUpperCase()} <select data-bgbonus="${k}">${[0, 1, 2].map((v) => `<option value="${v}" ${(ch.bgBonus[k] || 0) === v ? 'selected' : ''}>+${v}</option>`).join('')}</select></label>`).join('')}
        ${bgBonusOk(b, ch.bgBonus) ? '' : '<span class="cb-warn">Pick +2/+1 or +1/+1/+1.</span>'}</div></div>` : '';
    return `${bgPick}<div class="seg" id="cb-method">${[['array', 'Standard array'], ['points', 'Point buy'], ['roll', 'Roll 4d6']].map(([k, l]) => `<button type="button" data-method="${k}" class="${ch.method === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="muted">${ch.method === 'array' ? 'Six set numbers (15, 14, 13, 12, 10, 8). We placed them for your class; swap them however you like.' : ch.method === 'points' ? `Spend ${POINT_BUDGET} points. <b>${POINT_BUDGET - spent} left.</b>` : ch.rolled ? 'Your rolls, best ones placed for your class. Swap them however you like.' : 'Roll four dice six times and keep the best three of each.'}
        ${ch.method === 'roll' ? ` <button type="button" class="btn small" data-act="roll">🎲 ${ch.rolled ? 'Roll again' : 'Roll'}</button>` : ''}</p>
      ${ch.method !== 'roll' || ch.rolled ? `<div class="cb-abs"><div class="cb-ab head"><span></span><span>Base</span><span>${ch.rules === '2024' ? 'Background' : 'Species'}</span><b>Score</b><span>Mod</span></div>${AB.map(row).join('')}</div>` : ''}
      ${asiCount(parts()) ? improveHtml(final) : ''}
      ${ch.extra.length ? parts().map((p) => p.key).filter((k) => !meetsNeeds(k, final)).map((k) => `<p class="cb-warn">Mixing classes asks a ${CLASSES.find((x) => x.key === k).name.toLowerCase()} for at least 13 ${needsText(k)}. Raise it, or check that your DM is fine with it.</p>`).join('') : ''}
      ${dupes ? '<p class="cb-warn">Each number can only be used once. Swap two to fix it.</p>' : ''}
      ${anc()?.choose ? `<div class="cb-picks"><b>${anc().name}: +1 to two abilities</b>${AB.filter((k) => !anc().choose.not.includes(k)).map((k) => `<label class="check"><input type="checkbox" data-bonus="${k}" ${ch.bonusPicks.includes(k) ? 'checked' : ''}/> ${k.toUpperCase()}</label>`).join('')}</div>` : ''}`;
  }

  // ability points and feats earned by level
  function improveHtml(final) {
    const n = asiCount(parts());
    const left = boostTotal() - boostUsed();
    const free = FEATS.filter((f) => !ch.feats.some((x) => x.key === f.key));
    return `<div class="cb-group"><b>Level rewards</b> <span class="muted">By level ${totalLevel()} you’ve earned ${n}. Each one is 2 ability points, or a feat instead.</span>
      ${ch.feats.map((x, i) => {
        const f = findFeat(x.key);
        return `<div class="bx-feat"><div><b>${esc(f.name)}</b> <span>${esc(f.text)}</span>${f.need ? ` <small class="${f.min && Object.entries(f.min).some(([k, v]) => final[k] < v) ? 'cb-warn' : 'muted'}">Needs ${f.need}.</small>` : ''}</div>
          ${f.half ? `<label>+1 to <select data-featab="${i}">${f.half.map((k) => `<option value="${k}" ${k === x.ab ? 'selected' : ''}>${k.toUpperCase()}</option>`).join('')}</select></label>` : ''}<button type="button" class="icon-btn" data-featdel="${i}" title="Remove ${esc(f.name)}">×</button></div>`;
      }).join('')}
      ${ch.feats.length < n ? `<select id="cb-addfeat" aria-label="Take a feat"><option value="">Take a feat instead of 2 points…</option>${free.map((f) => `<option value="${f.key}" title="${esc(f.text)}">${esc(f.name)}: ${esc(f.text)}</option>`).join('')}</select><small class="muted">These are short reminders. The full wording is in the Player’s Handbook, or on the <a href="${FEAT_WIKI}" target="_blank" rel="noopener">5e wiki</a>.</small>` : ''}
      ${boostTotal() ? `<div><b>${boostTotal()} ability points</b> ${left ? `<span class="cb-warn">${left} left to spend.</span>` : '<span class="muted">All spent.</span>'}</div>
      <div class="bx-boosts">${AB.map((k) => `<div><span>${k.toUpperCase()}</span><button type="button" data-boost="${k}:-1" ${ch.boosts[k] ? '' : 'disabled'} aria-label="Less ${k}">−</button><b>+${ch.boosts[k] || 0}</b><button type="button" data-boost="${k}:1" ${left > 0 && final[k] < 20 ? '' : 'disabled'} aria-label="More ${k}">+</button></div>`).join('')}</div>` : ''}</div>`;
  }

  function skillStep() {
    const c = cls();
    const fixed = new Set([...(anc()?.skills || []), ...(bg()?.skills || [])]);
    const options = classSkillOptions(c).filter((k) => !fixed.has(k));
    const chosen = new Set([...fixed, ...ch.skills, ...ch.extraSkills, ...(ch.bgSkills || [])]);
    const expert = expertCount(parts());
    return `${shelves(BACKGROUNDS.filter(forRules), ch.background, 'backgrounds', (x) => `<button type="button" class="cb-card ${x.key === ch.background ? 'on' : ''}" data-bg="${x.key}"><b>${esc(x.name)}</b><small>${esc(x.text)}</small>${suits(x) ? '<small class="good-tag">Good match</small>' : ''}${x.feat ? `<small class="src-line">Feat: ${esc(x.feat)}. ${esc(ORIGIN_FEATS[x.feat])}</small>` : ''}${x.skills ? `<small class="src-line">${x.skills.map(skillName).join(', ')}</small>` : ''}</button>`)}
      ${bg().key === 'custom' ? `<div class="cb-group"><b>Background skills: pick 2</b><div class="cb-skills">${SKILLS.filter((s) => !fixed.has(s.key) && !ch.skills.includes(s.key)).map((s) => skillBox('bgskill', s.key, (ch.bgSkills || []).includes(s.key))).join('')}</div></div>` : ''}
      <div class="cb-group"><b>${c.name} skills: pick ${c.skillCount}</b> <span class="muted">(${ch.skills.length} picked)</span><div class="cb-skills">${options.map((k) => skillBox('skill', k, ch.skills.includes(k), (ch.bgSkills || []).includes(k))).join('')}</div></div>
      ${expert ? `<div class="cb-group"><b>Expertise: pick ${expert} you’re amazing at</b><div class="cb-skills">${[...chosen].map((k) => `<label class="check"><input type="checkbox" data-expert="${k}" ${ch.expertise.includes(k) ? 'checked' : ''}/> ${skillName(k)}</label>`).join('')}</div></div>` : ''}
      ${fixed.size ? `<p class="muted">Already yours: ${[...fixed].map(skillName).join(', ')}.</p>` : ''}`;
  }

  const STYLES = { Archery: '+2 to hit with bows and crossbows', Defense: '+1 AC in armor', Dueling: '+2 damage with one one-handed weapon', 'Great Weapon Fighting': 'reroll 1s and 2s on two-handed weapon damage', Protection: 'use your shield to help a friend', 'Two-Weapon Fighting': 'full damage with your second weapon' };
  const styled = () => parts().some((p) => p.cls.features.some(([lv, n]) => n === 'Fighting Style' && lv <= p.lv));
  const spent = () => Object.entries(ch.cart).reduce((n, [k, q]) => n + ITEMS[k].cost * q, 0);
  const goldNow = () => ch.gold ?? START_GOLD[ch.cls];
  function gearStep() {
    const c = cls();
    const t = buildCharacter(choice());
    return `<div class="seg" style="justify-self:start"><button type="button" data-shop="" class="${ch.shop ? '' : 'on'}">Ready-made set</button><button type="button" data-shop="1" class="${ch.shop ? 'on' : ''}">Shop with gold</button></div>
      ${ch.shop ? shopHtml(t) : `<div class="cb-group"><b>Starting gear</b>${c.kits.map((k, i) => `<label class="check cb-kit"><input type="radio" name="kit" data-kit="${i}" ${ch.kit === i ? 'checked' : ''}/> <span><b>${esc(k.name)}</b><br><small class="muted">${esc(k.gear)}</small></span></label>`).join('')}</div>`}
      ${styled() ? `<div class="cb-group"><b>Fighting style</b><select id="cb-style">${Object.entries(STYLES).map(([k, d]) => `<option value="${k}" ${k === t.sheet.style ? 'selected' : ''}>${k}: ${d}</option>`).join('')}</select></div>` : ''}
      <div class="cb-group"><b>With this gear</b><div class="sums"><div><span>Armor class</span><b>${t.ac}</b></div>${t.attacks.filter((a) => a.kind !== 'heal').map((a) => `<div><span>${esc(a.name)}</span><b>${signed(a.bonus)}</b><small>to hit, ${esc(a.damage)} damage</small></div>`).join('')}</div>
        ${gearStats(t.sheet, classParts(t.sheet)).notes.map((n) => `<p class="cb-warn">${esc(n)}</p>`).join('')}</div>
      <div class="cb-group"><b>Your color on the map</b><div class="swatch-row">${COLORS.map((c) => `<button type="button" class="cb-color ${c === ch.color ? 'on' : ''}" data-color="${c}" style="background:${c}"></button>`).join('')}</div></div>`;
  }
  function shopHtml(t) {
    const know = training(parts(), ch.feats, ch.ancestry);
    const q = (ch.shopQuery || '').toLowerCase();
    const list = Object.values(ITEMS).filter((i) => (q ? i.name.toLowerCase().includes(q) : i.group === ch.shelf)).sort((a, b) => trained(know, b.key) - trained(know, a.key));
    const left = goldNow() - spent();
    return `<div class="cb-group"><div class="bx-purse"><label>Starting gold <input id="cb-gold" type="number" min="0" max="100000" value="${goldNow()}" /></label><span>Spent <b>${price(spent())}</b></span><span class="${left < -0.001 ? 'cb-warn' : ''}">Left <b>${left < -0.001 ? `−${price(-left)}` : price(left)}</b></span><button type="button" class="btn small" data-act="stock">Fill my basket for me</button></div>
        <small class="muted">${START_GOLD[ch.cls]} gold is usual for a new ${cls().name.toLowerCase()}. If your DM gives you more, change the number.</small>
        ${Object.keys(ch.cart).length ? `<div class="bx-cart">${Object.entries(ch.cart).map(([k, n]) => `<span>${esc(ITEMS[k].name)}${n > 1 ? ` ×${n}` : ''}${t.sheet.items.find((i) => i.k === k)?.on ? ' <small class="good-tag">on</small>' : ''}<button type="button" data-less="${k}" title="Take one out">×</button></span>`).join('')}</div>` : '<p class="muted">Your basket is empty.</p>'}</div>
      <div class="cb-group"><div class="bx-tools"><div class="seg">${GROUPS.map((g) => `<button type="button" data-shelf="${g}" class="${!q && g === ch.shelf ? 'on' : ''}">${g}</button>`).join('')}</div><input type="search" id="cb-shop-q" placeholder="Search the shop" value="${esc(ch.shopQuery || '')}" aria-label="Search the shop" /></div>
        <div class="bx-shop">${list.map((i) => `<div class="${trained(know, i.key) ? '' : 'dim'}"><div><b>${esc(i.name)}</b><small>${esc(i.text)}${trained(know, i.key) ? '' : ' · not trained'}</small></div><span>${price(i.cost)}</span><button type="button" class="btn small" data-buy="${i.key}" ${i.cost > left + 0.001 ? 'disabled' : ''}>Buy</button></div>`).join('') || '<p class="muted">Nothing by that name.</p>'}</div></div>`;
  }

  function spellStep() {
    const list = casters();
    return list.map((p) => spellsFrom(p, list.length > 1)).join('');
  }
  function spellsFrom(p, many) {
    const o = spellOptions(p);
    const h = p.hold;
    if (!h.cantripPicks) defaultSpells(p);
    const q = (ch.spellQuery || '').toLowerCase();
    const pick = (sp, list, kind) => `<label class="cb-spell ${list.includes(sp.name) ? 'on' : ''}"><input type="checkbox" data-of="${p.key}" data-${kind}="${esc(sp.name)}" ${list.includes(sp.name) ? 'checked' : ''}/>
      <span><b>${esc(sp.name)}</b> <small class="muted">${esc(sp.time)} · ${esc(sp.range)}</small><br><small>${esc(sp.text)}</small>${sp.page ? ` <a href="${esc(sp.page)}" target="_blank" rel="noopener">Full rules</a>` : ''}</span></label>`;
    const how = o.counts.how === 'prepared' ? 'Pick the spells you have ready today. You can change them after every long rest on the sheet.' : o.counts.how === 'in your spellbook' ? 'These go in your spellbook. You can add more as you find them.' : 'These are the spells you know. You learn more as you level up.';
    return `${many ? `<h2>${p.cls.name} spells</h2>` : ''}<p class="muted">${how}</p>
      ${o.cantrips.length ? `<div class="cb-group"><b>Cantrips: pick ${o.counts.cantrips}</b> <span class="muted">(${h.cantripPicks.length} picked) · free to cast, as often as you like</span><div class="cb-spells">${o.cantrips.map((sp) => pick(sp, h.cantripPicks, 'cantrip')).join('')}</div></div>` : ''}
      ${o.spells.length && o.counts.spells ? `<div class="cb-group"><b>Spells: pick ${o.counts.spells}</b> <span class="muted">(${h.spellPicks.length} picked) · each cast uses a spell slot${p.cls.caster === 'pact' && arcana(p.lv) ? ' · one each of level 6 and up, once a day' : ''}</span>
        <input type="search" id="cb-spell-q-${p.key}" class="spell-q" placeholder="Search spells" value="${esc(ch.spellQuery || '')}" aria-label="Search spells" />
        ${Array.from({ length: o.maxSlot }, (_, i) => o.maxSlot - i).map((lv) => {
          const list = o.spells.filter((sp) => sp.level === lv && sp.name.toLowerCase().includes(q));
          return list.length ? `<details class="bx-lv" data-lv="${lv}" ${q || !(ch.shut || []).includes(lv) ? 'open' : ''}><summary>Level ${lv} <small class="muted">${o.spells.filter((sp) => sp.level === lv && h.spellPicks.includes(sp.name)).length} picked</small></summary><div class="cb-spells">${list.map((sp) => pick(sp, h.spellPicks, 'spellpick')).join('')}</div></details>` : '';
        }).join('')}</div>` : ''}`;
  }

  function detailStep() {
    const b = ch.bio;
    const line = (k, label, ph) => `<label>${label}<input data-bio="${k}" maxlength="${BIO[k]}" value="${esc(b[k] || '')}" placeholder="${ph}" /></label>`;
    const idea = (k, label, help) => `<div class="bx-idea"><div><b>${label}</b><button type="button" class="btn small" data-idea="${k}">🎲 Idea</button></div><textarea data-bio="${k}" rows="2" maxlength="${BIO[k]}" placeholder="${help}" aria-label="${label}">${esc(b[k] || '')}</textarea></div>`;
    return `<div class="cb-group bx-pic"><b>Picture</b><div class="row"><button type="button" class="btn" data-act="portrait">${ch.portrait ? 'Change picture' : 'Choose a picture'}</button>${ch.portrait ? '<button type="button" class="btn" data-act="noportrait">Remove</button>' : ''}<span class="muted">It also becomes their token on the map.</span></div><input type="file" id="cb-portrait" accept="image/*" hidden /></div>
      <div class="cb-group"><b>Personality</b><div class="bx-ideas">${idea('personality', 'How they act', 'What would a friend say about them?')}${idea('ideal', 'What they believe in', 'Something they’d stand up for')}${idea('bond', 'Who or what they care about', 'A person, a place, a promise')}${idea('flaw', 'Their weakness', 'What gets them into trouble?')}</div></div>
      <div class="cb-group"><b>Looks and basics</b>${idea('look', 'What people notice first', 'Hair, clothes, a scar, the way they walk')}
        <div class="bx-basics"><label>Alignment<select data-bio="alignment"><option value="">Not sure yet</option>${ALIGNMENTS.map((a) => `<option ${a === b.alignment ? 'selected' : ''}>${a}</option>`).join('')}</select></label>${line('age', 'Age', '24')}${line('height', 'Height', '5 ft 8')}${line('faith', 'Faith', 'A god, a cause, or nothing')}</div></div>
      <div class="cb-group"><b>Backstory</b><textarea data-bio="backstory" rows="6" maxlength="${BIO.backstory}" placeholder="Where did they grow up? Why did they leave? Two sentences is plenty.">${esc(b.backstory || '')}</textarea></div>`;
  }

  function reviewStep() {
    const c = cls();
    let t;
    try {
      t = buildCharacter(choice());
    } catch (err) {
      return `<p class="cb-warn">${esc(err.message)}</p>`;
    }
    ch.result = t;
    const s = t.sheet;
    const d = derive(s);
    const reward = (k) => (ch.boosts[k] || 0) + ch.feats.filter((f) => f.ab === k).length;
    const extra = (k) => s.abilities[k] - ch.base[k] - reward(k);
    const name = (k) => ABILITIES.find((x) => x.key === k).name;
    const sum = (label, total, how) => `<div><span>${label}</span><b>${total}</b><small>${how}</small></div>`;
    return `<div class="cb-review">
      <div class="cb-hero"><span class="cb-dot" style="background:${ch.color}">${esc(t.name.slice(0, 2).toUpperCase())}</span><div><b>${esc(t.name)}</b><div class="muted">Level ${s.level} ${esc(s.race)} ${esc(s.cls)}${s.subclass ? `, ${esc(s.subclass)}` : ''} · ${esc(bg().name)}</div></div></div>
      <h2>The numbers you’ll use most</h2>
      <div class="sums">${sum('Hit points', t.maxHp, `${parts().map((p) => `${p.lv > 1 || parts().length > 1 ? p.lv : ''}d${p.cls.hitDie}`).join(' + ')} hit dice, ${signed(d.mods.con)} Constitution a level${anc().hpPerLevel ? `, +${anc().hpPerLevel} ${anc().name}` : ''}${ch.feats.some((f) => f.key === 'tough') ? ', +2 Tough' : ''}`)}
        ${sum('Armor class', t.ac, s.items.filter((i) => i.on && (ITEMS[i.k].armor || ITEMS[i.k].shield)).map((i) => esc(itemName(i))).join(' and ') || 'no armor')}
        ${sum('Initiative', signed(t.initMod), `${signed(d.mods.dex)} Dexterity${t.initMod - d.mods.dex ? ` ${signed(t.initMod - d.mods.dex)} Alert` : ''}`)}
        ${sum('Speed', `${t.speed} ft`, `${t.speed / 5} squares a turn`)}
        ${sum('Proficiency bonus', signed(d.prof), `level ${s.level}, added to things you’re trained in`)}
        ${sum('Passive perception', d.passivePerception, `10 ${signed(d.skills.perception)} Perception${d.passivePerception - 10 - d.skills.perception ? ' +5 Observant' : ''}`)}
        ${d.spellDC === null ? '' : sum('Spell save DC', d.spellDC, `8 ${signed(d.prof)} proficiency ${signed(d.mods[s.spellAbility])} ${name(s.spellAbility)}`) + sum('Spell attack', signed(d.spellAttack), `${signed(d.prof)} proficiency ${signed(d.mods[s.spellAbility])} ${name(s.spellAbility)}`)}</div>
      <h2>Abilities</h2>
      <div class="table-scroll"><table class="sum-table"><thead><tr><th>Ability</th><th>Base</th><th>${ch.rules === '2024' ? 'Background' : 'Species'}</th>${asiCount(parts()) ? '<th>Level rewards</th>' : ''}<th>Total</th><th>Modifier</th><th>Saving throw</th></tr></thead><tbody>
        ${AB.map((k) => `<tr><th>${name(k)}</th><td>${ch.base[k]}</td><td>${extra(k) ? `+${extra(k)}` : '<span class="dash">–</span>'}</td>${asiCount(parts()) ? `<td>${reward(k) ? `+${reward(k)}` : '<span class="dash">–</span>'}</td>` : ''}<td>${s.abilities[k]}</td><td><b>${signed(d.mods[k])}</b></td><td class="${s.saves.includes(k) ? 'trained' : ''}">${signed(d.saves[k])}</td></tr>`).join('')}</tbody></table></div>
      <h2>Skills</h2><p class="muted">Ability modifier, plus your proficiency bonus where you’re trained (in gold)${Object.values(s.skills).includes(2) ? ', doubled for expertise' : ''}.</p>
      <div class="sum-skills">${SKILLS.map((k) => `<div class="${s.skills[k.key] ? 'trained' : ''}"><span>${k.name} <small>${k.ability.toUpperCase()}</small></span><b>${signed(d.skills[k.key])}</b></div>`).join('')}</div>
      <h2>Attacks</h2>
      <div class="sums">${t.attacks.map((a) => sum(esc(a.name), a.kind === 'heal' ? a.damage : signed(a.bonus), a.kind === 'heal' ? 'healing' : `to hit, then ${a.damage} damage`)).join('')}</div>
      ${ch.feats.length ? `<h2>Feats</h2><p>${ch.feats.map((f) => esc(findFeat(f.key).name)).join(', ')}</p>` : ''}
      <h2>Equipment</h2><p>${s.items.map((i) => `${esc(itemName(i))}${i.n > 1 ? ` ×${i.n}` : ''}`).join(', ')}${s.inventory ? `. ${esc(s.inventory)}` : ''}. ${s.coins.gp} gold${s.coins.sp ? `, ${s.coins.sp} silver` : ''}${s.coins.cp ? `, ${s.coins.cp} copper` : ''} left.</p>
      ${s.spellList.length ? `<h2>Spells</h2><p>${s.spellList.map((n) => `${esc(n)}${spellByName(n)?.level === 0 ? ' <small class="muted">(cantrip)</small>' : ''}`).join(', ')}</p>` : ''}</div>`;
  }

  // the style they picked, or the one that fits the gear
  const styleNow = () => (styled() ? ch.style || (!ch.shop && cls().kits[ch.kit]?.fightingStyle) || (ch.cls === 'ranger' ? 'Archery' : 'Defense') : '');
  const choice = () => ({
    ...ch, style: styleNow(), skills: ch.skills, extraSkills: [...ch.extraSkills, ...(ch.bgSkills || [])],
...(ch.cantripPicks && casters().some((p) => p.hold === ch) ? { cantrips: ch.cantripPicks, spellPicks: ch.spellPicks } : {}),
  });

  {
    {
      root.innerHTML = '<form class="bx" autocomplete="off"></form>';
      const form = root.querySelector('form');
      form.addEventListener('submit', (e) => e.preventDefault());
      let shown = -1;
      const rerender = () => {
        const at = document.activeElement?.closest?.('.bx') && (document.activeElement.id || '');
        const scroll = form.querySelector('.cb-spells')?.scrollTop;
        form.innerHTML = html();
        if (at) form.querySelector(`#${at}`)?.focus();
        if (scroll) for (const x of form.querySelectorAll('.cb-spells')) x.scrollTop = scroll;
        if (shown !== ch.step) window.scrollTo(0, 0);
        shown = ch.step;
      };
      const pickClass = (key) => {
        if (ch.cls === key) return;
        Object.assign(ch, { cls: key, subclass: '', cantripPicks: null, spellPicks: null, skills: [], expertise: [], kit: 0, placed: false, slot: null, style: '', cart: {}, gold: null, extra: ch.extra.filter((e) => e.cls !== key) });
        if (!ch.bgChosen) ch.background = goodBackground();
        fillIn();
        placeScores();
      };
      const pickSpecies = (key) => {
        ch.ancestry = key;
        ch.bonusPicks = [];
        ch.flex = [];
        ch.extraSkills = [];
        ch.boosts = {}; // spread again, in case the new species already hits 20
        fillIn();
      };
      const placeScores = () => {
        ch.method = 'array';
        suggest(STANDARD_ARRAY);
        ch.slot = Object.fromEntries(AB.map((k) => [k, STANDARD_ARRAY.indexOf(ch.base[k])]));
        ch.placed = true;
        placeBoosts();
      };
      // a sensible basket: what the ready-made set has, then the best armor that still fits the purse
      function stock() {
        const kit = cls().kits[0];
        const know = training(parts(), ch.feats, ch.ancestry);
        ch.cart = {};
        const add = (k, n = 1) => {
          if (ITEMS[k] && trained(know, k) && spent() + ITEMS[k].cost * n <= goldNow()) ch.cart[k] = n;
        };
        kit.weapons.forEach((w) => add(w));
        if (kit.shield) add('shield');
        if (ch.cart.lightCrossbow) add('crossbow-bolts-20');
        if (ch.cart.shortbow || ch.cart.longbow) add('arrows-20');
        if (cls().caster === 'full' && cls().key !== 'cleric') add(cls().key === 'druid' ? 'druidic-focus' : 'arcane-focus');
        const worth = (k) => gearStats({ abilities: finalScores(ch), level: 1, feats: [], items: [{ k, n: 1, on: true }] }, parts()).ac;
        const suit = Object.values(ITEMS).filter((i) => i.armor && trained(know, i.key) && (!i.armor.str || finalScores(ch).str >= i.armor.str) && spent() + i.cost <= goldNow()).sort((a, b) => worth(b.key) - worth(a.key) || a.cost - b.cost)[0];
        if (suit && worth(suit.key) > gearStats({ abilities: finalScores(ch), level: 1, feats: [], items: [] }, parts()).ac) add(suit.key);
        for (const k of ['backpack', 'bedroll', 'tinderbox', 'waterskin', 'rope-50-ft']) add(k);
        add('torch', 5);
        add('rations-1-day', 5);
      }
      function pickForMe() {
        const at = STEPS()[ch.step];
        if (at === 'Class') {
          const fits = CLASSES.filter((c) => CLASS_HELP[c.key].easy < 3);
          pickClass(pick1(fits.filter((c) => c.key !== ch.cls)).key);
          if (ch.level >= subclassLevel(cls(), ch.rules)) ch.subclass = pick1(SUBCLASSES[ch.cls]).key;
        } else if (at === 'Background') {
          const list = BACKGROUNDS.filter((x) => forRules(x) && x.key !== 'custom' && !x.book);
          const good = list.filter((x) => suits(x) && x.key !== ch.background);
          ch.background = pick1(good.length ? good : list).key;
          ch.bgBonus = {};
          fillIn();
        } else if (at === 'Species') {
          const list = ANCESTRIES.filter((x) => forRules(x) && x.key !== ch.ancestry && !x.book);
          const good = list.filter(speciesSuits);
          pickSpecies(pick1(good.length ? good : list).key);
        } else if (at === 'Abilities') {
          ch.bonusPicks = [];
          ch.bgBonus = {};
          placeScores();
          fillIn();
        } else if (at === 'Equipment') {
          if (ch.shop) stock();
          else ch.kit = Math.floor(Math.random() * cls().kits.length);
          ch.color = pick1(COLORS.filter((x) => x !== ch.color));
        }
      }
      form.addEventListener('click', (e) => {
        const b = e.target.closest('button[type=button]');
        if (!b || b.disabled) return;
        if (b.dataset.go !== undefined) {
          const g = b.dataset.go;
          ch.step = g === 'next' ? ch.step + 1 : g === 'back' ? ch.step - 1 : Number(g);
          ch.seen = Math.max(ch.seen, ch.step);
          ch.pickQuery = '';
          if (STEPS()[ch.step] === 'Abilities' && !ch.placed) placeScores();
        } else if (b.dataset.pick) {
          if (STEPS()[ch.step] === 'Species') pickSpecies(b.dataset.pick);
          else pickClass(b.dataset.pick);
        } else if (b.dataset.sub) ch.subclass = b.dataset.sub;
        else if (b.dataset.bg) {
          ch.background = b.dataset.bg;
          ch.bgChosen = true;
          ch.bgBonus = {};
          fillIn();
        } else if (b.dataset.act === 'forme') pickForMe();
        else if (b.dataset.idea) ch.bio[b.dataset.idea] = pick1(IDEAS[b.dataset.idea].filter((x) => x !== ch.bio[b.dataset.idea]));
        else if (b.dataset.act === 'portrait') return form.querySelector('#cb-portrait').click();
        else if (b.dataset.act === 'noportrait') ch.portrait = '';
        else if (b.dataset.xdel) {
          ch.extra.splice(Number(b.dataset.xdel), 1);
          ch.boosts = {};
          fillIn();
        } else if (b.dataset.featdel) {
          ch.feats.splice(Number(b.dataset.featdel), 1);
          ch.boosts = {};
          fillIn();
        } else if ('shop' in b.dataset) ch.shop = !!b.dataset.shop;
        else if (b.dataset.shelf) Object.assign(ch, { shelf: b.dataset.shelf, shopQuery: '' });
        else if (b.dataset.buy) ch.cart[b.dataset.buy] = (ch.cart[b.dataset.buy] || 0) + 1;
        else if (b.dataset.less) {
          if (--ch.cart[b.dataset.less] < 1) delete ch.cart[b.dataset.less];
        } else if (b.dataset.act === 'stock') stock();
        else if (b.dataset.boost) {
          const [k, n] = b.dataset.boost.split(':');
          ch.boosts[k] = Math.max(0, (ch.boosts[k] || 0) + Number(n));
        }
        else if (b.dataset.act === 'name') ch.name = randomName();
        else if (b.dataset.act === 'quit') return onCancel?.(!!ch.cls);
        else if (b.dataset.act === 'finish') {
          try {
            const { result, spellQuery, shopQuery, pickQuery, opened, step, seen, portrait, bio, ...build } = ch;
            return onDone({ ...buildCharacter(choice()), color: ch.color, portrait, build });
          } catch (err) {
            return toast(err.message, 'error');
          }
        } else if (b.dataset.rules) {
          if (ch.rules !== b.dataset.rules) {
            ch.rules = b.dataset.rules;
            ch.ancestry = '';
            ch.background = goodBackground();
            ch.bgChosen = false;
            ch.bgBonus = {};
            ch.bonusPicks = [];
            ch.extraSkills = [];
            ch.bgSkills = [];
            clearSpells();
            fillIn();
          }
        } else if (b.dataset.method) {
          ch.method = b.dataset.method;
          if (ch.method === 'points') ch.base = Object.fromEntries(AB.map((k) => [k, 8]));
          if (ch.method === 'array') {
            suggest(STANDARD_ARRAY);
            ch.slot = Object.fromEntries(AB.map((k) => [k, STANDARD_ARRAY.indexOf(ch.base[k])]));
          }
          if (ch.method === 'roll' && ch.rolled) assignPool(ch.rolled);
          placeBoosts();
        } else if (b.dataset.act === 'roll') {
          ch.rolled = rollScores();
          assignPool(ch.rolled);
          placeBoosts();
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
        else if (t.dataset.expert) toggle(ch.expertise, t.dataset.expert, expertCount(parts()));
        else if (t.dataset.kit) ch.kit = Number(t.dataset.kit);
        else if (t.dataset.bgbonus) ch.bgBonus = { ...ch.bgBonus, [t.dataset.bgbonus]: Number(t.value) };
        else if (t.dataset.flex) {
          const i = Number(t.dataset.flex);
          const was = ch.flex[i];
          ch.flex[i] = t.value;
          if (ch.flex[1 - i] === t.value) ch.flex[1 - i] = was; // the two swap rather than stack
          placeBoosts();
        } else if (t.dataset.xlevel) {
          const e2 = ch.extra[t.dataset.xlevel];
          e2.level = Math.max(1, Math.min(20 - totalLevel() + e2.level, Number(t.value) || 1));
          clearSpells();
          ch.boosts = {};
          fillIn();
        } else if (t.dataset.xsub) ch.extra[t.dataset.xsub].subclass = t.value;
        else if (t.dataset.xskill) ch.extra[t.dataset.xskill].skill = t.value;
        else if (t.id === 'cb-addclass' && t.value) {
          const x = CLASSES.find((k) => k.key === t.value);
          const good = GOOD_SKILLS[x.key].filter((k) => !ch.skills.includes(k) && !(bg()?.skills || []).includes(k));
          ch.extra.push({ cls: x.key, level: 1, subclass: '', skill: ['bard', 'ranger', 'rogue'].includes(x.key) ? good[0] || GOOD_SKILLS[x.key][0] : '' });
          fillIn();
          // put the best scores where both classes need them
          if (ch.placed && ch.method === 'array') placeScores();
        } else if (t.id === 'cb-addfeat' && t.value) {
          const f = findFeat(t.value);
          ch.feats.push({ key: f.key, ...(f.half ? { ab: cls().primary.find((k) => f.half.includes(k)) || f.half[0] } : {}) });
          placeBoosts();
        } else if (t.dataset.featab) {
          ch.feats[t.dataset.featab].ab = t.value;
          placeBoosts();
        } else if (t.id === 'cb-gold') ch.gold = Math.max(0, Number(t.value) || 0);
        else if (t.id === 'cb-style') ch.style = t.value;
        else if (t.dataset.cantrip) {
          const p = parts().find((x) => x.key === t.dataset.of);
          toggle(p.hold.cantripPicks, t.dataset.cantrip, spellOptions(p).counts.cantrips);
        } else if (t.dataset.spellpick) {
          const p = parts().find((x) => x.key === t.dataset.of);
          const n = t.dataset.spellpick;
          const lv = spellByName(n).level;
          const max = spellOptions(p).counts.spells;
          const high = p.hold.spellPicks.filter((x) => spellByName(x).level > 5);
          const full = p.cls.caster === 'pact' && (lv > 5 ? high.some((x) => spellByName(x).level === lv) : p.hold.spellPicks.length - high.length >= max - arcana(p.lv));
          toggle(p.hold.spellPicks, n, full ? 0 : max);
        } else if (t.dataset.bio) {
          ch.bio[t.dataset.bio] = t.value;
          return;
        } else if (t.id === 'cb-portrait') {
          if (t.files[0]) shrinkPortrait(t.files[0]).then((p) => {
            ch.portrait = p;
            rerender();
          }, (err) => toast(err.message, 'error'));
          return;
        }
        else if (t.id === 'cb-name') {
          ch.name = t.value;
          return;
        } else if (t.id === 'cb-level') {
          ch.level = Math.max(1, Math.min(20 - ch.extra.reduce((n, e) => n + e.level, 0), Number(t.value) || 1));
          fillIn();
          clearSpells(); // counts change with level: suggest again
        }
        else return;
        rerender();
      });
      form.addEventListener('toggle', (e) => {
        const g = e.target.dataset?.group;
        if (g) ch.opened = [...(ch.opened || []).filter((x) => x !== g), ...(e.target.open ? [g] : [])];
        if (!e.target.dataset?.lv || ch.spellQuery) return;
        const lv = Number(e.target.dataset.lv);
        ch.shut = [...(ch.shut || []).filter((x) => x !== lv), ...(e.target.open ? [] : [lv])];
      }, true);
      form.addEventListener('input', (e) => {
        if (e.target.id === 'cb-name') ch.name = e.target.value;
        else if (e.target.dataset.bio) ch.bio[e.target.dataset.bio] = e.target.value;
        else if (e.target.matches('.spell-q, #cb-shop-q, #cb-pick-q')) {
          const { id, value, selectionStart: at } = e.target;
          ch[id === 'cb-shop-q' ? 'shopQuery' : id === 'cb-pick-q' ? 'pickQuery' : 'spellQuery'] = value;
          rerender();
          form.querySelector(`#${id}`).setSelectionRange(at, at);
        }
      });
      if (ch.cls && !state) {
        ch.background = goodBackground();
        fillIn();
        placeScores();
      }
      rerender();
    }
  }
}

/** Level-up dialog from the character sheet. Returns the token patch, or null. */
export async function openLevelUp(token) {
  const next = (token.sheet?.level || 1) + 1;
  const parts = classParts(token.sheet);
  let options;
  try {
    options = nextLevel(token); // throws when there's nothing to level
  } catch (err) {
    toast(err.message, 'error');
    return null;
  }
  let key = options.cls.key;
  const owned = new Set(parts.map((p) => p.key));
  const body = () => {
    const o = nextLevel(token, key);
    const free = FEATS.filter((f) => !(token.sheet.feats || []).some((x) => x.key === f.key));
    let preview = [];
    if (!o.asi && !o.subclass) preview = levelUp(token, {}, '', { cls: key }).changes;
    return `${o.isNew && !meetsNeeds(key, token.sheet.abilities) ? `<p class="cb-warn">The rules ask for at least 13 ${needsText(key)} to become a ${o.cls.name.toLowerCase()}. Check that your DM is fine with it.</p>` : ''}
      ${o.asi ? `<p>${o.cls.name} level ${o.lv} brings <b>2 ability points or a feat</b>.</p>
        <label>Feat<select name="feat"><option value="">No feat, I’ll take the points</option>${free.map((f) => `<option value="${f.key}">${esc(f.name)}: ${esc(f.text)}</option>`).join('')}</select></label><label data-half hidden>Raise by 1<select name="featab"></select></label>
        <div class="cb-asi">${AB.map((k) => `<label>${k.toUpperCase()} <small class="muted">${token.sheet.abilities[k]}</small><select name="asi-${k}"><option value="0">+0</option><option value="1">+1</option><option value="2">+2</option></select></label>`).join('')}</div>` : ''}
      ${o.subclass ? `<label>Choose your subclass<select name="subclass">${SUBCLASSES[key].map((x) => `<option value="${x.key}">${esc(x.name)} (${esc(SOURCES[x.source])})</option>`).join('')}</select></label><p class="muted"><a href="/classes#${key}" target="_blank" rel="noopener">Compare them on the Classes page</a></p>` : ''}
      ${preview.length ? `<ul class="cb-traits">${preview.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}`;
  };
  const f = await modal(`<h2>Level up to ${next}</h2>
    <label>Which class grows?<select name="cls">${parts.map((p) => `<option value="${p.key}">${p.cls.name} ${p.lv} → ${p.lv + 1}</option>`).join('')}${parts.length < 3 ? `<optgroup label="Start another class">${CLASSES.filter((c) => !owned.has(c.key)).map((c) => `<option value="${c.key}">${c.name} 1${meetsNeeds(c.key, token.sheet.abilities) ? '' : ` (needs 13 ${needsText(c.key)})`}</option>`).join('')}</optgroup>` : ''}</select></label>
    <div id="lv-body">${body()}</div>
    <p class="muted">Hit points go up by the average for your class. Add new spells on the sheet.</p>
    <div class="actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary">Level up</button></div>`, {
    onOpen(dlg) {
      dlg.addEventListener('change', (e) => {
        if (e.target.name === 'cls') {
          key = e.target.value;
          dlg.querySelector('#lv-body').innerHTML = body();
        } else if (e.target.name === 'feat') {
          const ft = findFeat(e.target.value);
          dlg.querySelector('.cb-asi').hidden = !!ft;
          const half = dlg.querySelector('[data-half]');
          half.hidden = !ft?.half;
          half.querySelector('select').innerHTML = (ft?.half || []).map((k) => `<option value="${k}">${k.toUpperCase()}</option>`).join('');
        }
      });
    },
  });
  if (!f) return null;
  const asi = {};
  for (const k of AB) if (Number(f.get(`asi-${k}`))) asi[k] = Number(f.get(`asi-${k}`));
  const feat = f.get('feat') ? { key: f.get('feat'), ab: f.get('featab') || undefined } : null;
  try {
    const r = levelUp(token, feat ? {} : asi, f.get('subclass') || '', { cls: key, feat });
    toast(`Level ${r.level}! ${r.changes.join(', ')}`, 'good');
    // keep the builder's own record in step, so the character can still be edited
    if (token.build) {
      const b = structuredClone(token.build);
      b.extra ||= [];
      b.feats = r.patch.sheet.feats || [];
      b.boosts ||= {};
      if (!feat) for (const [k, v] of Object.entries(asi)) b.boosts[k] = (b.boosts[k] || 0) + v;
      const now = classParts(r.patch.sheet);
      Object.assign(b, { level: now[0].lv, subclass: now[0].sub || '' });
      b.extra = now.slice(1).map((p) => ({ skill: '', ...(b.extra.find((e) => e.cls === p.key) || {}), cls: p.key, level: p.lv, subclass: p.sub || '' }));
      r.patch.build = b;
    }
    return r.patch;
  } catch (err) {
    toast(err.message, 'error');
    return null;
  }
}
