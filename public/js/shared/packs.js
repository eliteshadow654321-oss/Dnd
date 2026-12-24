// Add-ons and books: bring in monsters, spells, items, random tables and reference text from elsewhere.
// Reads Emberhold packs, 5etools-style JSON (including homebrew), Foundry VTT actor exports,
// stat blocks pasted as text, and book text (Markdown, plain text, or text pulled from a PDF).
// Everything imported stays inside one table: Emberhold itself ships only the free SRD 5.1.
import { parse as parseDice } from './dice.js';

export const LIMITS = { monsters: 500, spells: 1500, items: 1500, tables: 300, docs: 3000, text: 6000, docText: 20000 };
const CR_OK = [0, 0.125, 0.25, 0.5, ...Array.from({ length: 30 }, (_, i) => i + 1)];
const ABS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const SIZE = { T: 1, S: 1, M: 1, L: 2, H: 3, G: 4 };
const COLORS = ['#8e5a3c', '#5c8a3a', '#6d6d72', '#7a4b8c', '#a33b3b', '#3d6f8c', '#8c7a3d'];

const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const int = (v, lo, hi, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};
const mod = (score) => Math.floor(((Number(score) || 10) - 10) / 2);
export const profForCr = (cr) => (cr < 5 ? 2 : cr < 9 ? 3 : cr < 13 ? 4 : cr < 17 ? 5 : cr < 21 ? 6 : cr < 25 ? 7 : cr < 29 ? 8 : 9);

export function parseCr(v) {
  if (v && typeof v === 'object') v = v.cr ?? v.value;
  const s = String(v ?? '').trim();
  const n = s.includes('/') ? Number(s.split('/')[0]) / Number(s.split('/')[1]) : Number(s);
  if (!Number.isFinite(n)) return 0;
  return CR_OK.reduce((best, c) => (Math.abs(c - n) < Math.abs(best - n) ? c : best), 0);
}

function okDice(d) {
  try {
    parseDice(d);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- cleaning (the server runs these too)
export function cleanMonster(m) {
  if (!m || typeof m !== 'object') return null;
  const name = str(m.name, 50);
  if (!name) return null;
  const attacks = (Array.isArray(m.attacks) ? m.attacks : []).slice(0, 6).map((a) => {
    const damage = str(a?.damage, 40).replace(/\s+/g, '');
    if (!damage || !okDice(damage)) return null;
    const out = { name: str(a.name, 30) || 'Attack', bonus: int(a.bonus, -5, 30, 0), damage, range: int(a.range, 1, 120, 1) };
    if (a.count > 1) out.count = int(a.count, 1, 4, 1);
    return out;
  }).filter(Boolean);
  const cr = parseCr(m.cr);
  const out = {
    name, cr,
    hp: int(m.hp, 1, 2000, 10), ac: int(m.ac, 1, 40, 10), speed: Math.round(int(m.speed, 0, 200, 30) / 5) * 5,
    initMod: int(m.initMod, -5, 15, 0), size: Math.min(4, Math.max(1, int(m.size, 1, 4, 1))),
    color: typeof m.color === 'string' && /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : COLORS[name.length % COLORS.length],
    attacks: attacks.length ? attacks : [{ name: 'Strike', bonus: profForCr(cr) + 2, damage: '1d6+2', range: 1 }],
  };
  const text = str(m.text, LIMITS.text);
  if (text) out.text = text;
  if (m.type) out.type = str(m.type, 40);
  return out;
}

const cleanEntry = (e, extra = []) => {
  if (!e || typeof e !== 'object') return null;
  const name = str(e.name, 80);
  if (!name) return null;
  const out = { name, text: str(e.text, LIMITS.text) };
  for (const k of extra) if (e[k] !== undefined && e[k] !== '') out[k] = typeof e[k] === 'number' ? e[k] : str(String(e[k]), 60);
  return out;
};
export const cleanSpell = (s) => {
  const c = cleanEntry(s, ['school', 'time', 'range', 'duration', 'components']);
  if (c) c.level = int(s.level, 0, 9, 0);
  return c;
};
export const cleanItem = (i) => cleanEntry(i, ['rarity', 'type']);
export function cleanTable(t) {
  if (!t || typeof t !== 'object') return null;
  const name = str(t.name, 80);
  const rows = (Array.isArray(t.rows) ? t.rows : []).map((r) => str(typeof r === 'string' ? r : r?.text, 400)).filter(Boolean).slice(0, 200);
  return name && rows.length ? { name, rows } : null;
}
export function cleanDoc(d) {
  if (!d || typeof d !== 'object') return null;
  const title = str(d.title, 120);
  const text = str(d.text, LIMITS.docText);
  return title && text ? { title, text } : null;
}

/** Make any parsed pack safe to keep. */
export function cleanPack(p) {
  if (!p || typeof p !== 'object') return null;
  const take = (list, fn, n) => (Array.isArray(list) ? list.map(fn).filter(Boolean).slice(0, n) : []);
  const out = {
    name: str(p.name, 80) || 'Imported pack',
    source: str(p.source, 40) || 'file',
    monsters: take(p.monsters, cleanMonster, LIMITS.monsters),
    spells: take(p.spells, cleanSpell, LIMITS.spells),
    items: take(p.items, cleanItem, LIMITS.items),
    tables: take(p.tables, cleanTable, LIMITS.tables),
    docs: take(p.docs, cleanDoc, LIMITS.docs),
  };
  return out.monsters.length + out.spells.length + out.items.length + out.tables.length + out.docs.length ? out : null;
}

export const packCounts = (p) => ({ monsters: p.monsters.length, spells: p.spells.length, items: p.items.length, tables: p.tables.length, docs: p.docs.length });

// ---------------------------------------------------------------- reading files
/**
 * @param {string} input  file contents or pasted text
 * @param {string} [filename]
 */
export function parsePack(input, filename = '') {
  const raw = String(input || '').trim();
  if (!raw) throw new Error('That file is empty.');
  const base = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  if (raw.startsWith('{') || raw.startsWith('[')) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error("That file looks like JSON but couldn't be read.");
    }
    const pack = fromJson(data, base);
    const clean = cleanPack(pack);
    if (!clean) throw new Error("Couldn't find any monsters, spells, items, tables or text in that file.");
    return clean;
  }
  if (/\bArmou?r Class\b/i.test(raw) && /\bHit Points\b/i.test(raw)) {
    const monsters = statBlocksFromText(raw);
    if (monsters.length) return cleanPack({ name: base || monsters[0].name, source: 'stat blocks', monsters });
  }
  if (/^\s*(d\d+|\d+\s*[.)-])/im.test(raw) && raw.split('\n').length < 220 && !/^#/m.test(raw)) {
    const table = tableFromText(raw, base);
    if (table) return cleanPack({ name: base || table.name, source: 'table', tables: [table] });
  }
  return cleanPack({ name: base || 'Notes', source: 'text', docs: docsFromText(raw, base || 'Notes') });
}

function fromJson(data, base) {
  if (Array.isArray(data)) {
    // a list of Foundry actors, or of our own monsters
    const monsters = data.map((d) => (d?.system || d?.data ? foundryMonster(d) : d)).filter(Boolean);
    return { name: base || 'Imported monsters', source: data[0]?.system ? 'Foundry VTT' : 'file', monsters };
  }
  if (data.emberholdPack) return { ...data, source: 'Emberhold' };
  if (data.system || data.data?.attributes) return { name: data.name || base, source: 'Foundry VTT', monsters: [foundryMonster(data)] };
  if (data.monster || data.spell || data.item || data.baseitem || data.table || data._meta) {
    const meta = data._meta?.sources?.[0];
    return {
      name: meta?.full || meta?.abbreviation || base || '5etools import',
      source: '5etools',
      monsters: (data.monster || []).map(toolsMonster),
      spells: (data.spell || []).map(toolsSpell),
      items: [...(data.item || []), ...(data.baseitem || [])].map(toolsItem),
      tables: (data.table || []).map(toolsTable),
    };
  }
  if (data.monsters || data.spells || data.items || data.tables || data.docs) return { ...data, name: data.name || base };
  return {};
}

// 5etools text has tags like {@hit 4} or {@damage 1d6 + 2}: keep the readable part
export function untag(s) {
  return String(s ?? '')
    .replace(/\{@(?:hit)\s+([^}|]+)[^}]*\}/g, (_, n) => `+${String(n).replace(/^\+/, '')}`)
    .replace(/\{@(?:h)\}/g, 'Hit: ')
    .replace(/\{@atk\s+([^}]+)\}/g, (_, k) => (k.includes('r') && !k.includes('m') ? 'Ranged Weapon Attack:' : k.includes('s') ? 'Spell Attack:' : 'Melee Weapon Attack:'))
    .replace(/\{@\w+\s+([^}|]+)(?:\|[^}]*)?\}/g, '$1')
    .replace(/\{@\w+\}/g, '');
}

function flatten(entries, depth = 0) {
  if (depth > 6 || entries == null) return '';
  if (typeof entries === 'string') return untag(entries);
  if (Array.isArray(entries)) return entries.map((e) => flatten(e, depth + 1)).filter(Boolean).join('\n');
  if (typeof entries === 'object') {
    const head = entries.name ? `${untag(entries.name)}. ` : '';
    if (entries.items) return head + flatten(entries.items, depth + 1);
    if (entries.entries) return head + flatten(entries.entries, depth + 1);
    if (entries.entry) return head + flatten(entries.entry, depth + 1);
    if (entries.rows) return (entries.rows || []).map((r) => r.map((c) => flatten(c, depth + 1)).join(' | ')).join('\n');
  }
  return '';
}

/** "+4 to hit, reach 5 ft. ... Hit: 5 (1d6 + 2) slashing damage" -> attack */
export function attackFromText(name, text) {
  const t = untag(text);
  const hit = t.match(/([+-]\d+)\s*to hit/i);
  const dmg = t.match(/\((\d+d\d+(?:\s*[+-]\s*\d+)?)\)/) || t.match(/\b(\d+d\d+(?:\s*[+-]\s*\d+)?)\b/);
  if (!hit || !dmg) return null;
  const reach = t.match(/reach\s+(\d+)\s*ft/i);
  const range = t.match(/range\s+(\d+)(?:\/\d+)?\s*ft/i);
  const squares = range && !reach ? Math.round(Number(range[1]) / 5) : Math.max(1, Math.round((Number(reach?.[1]) || 5) / 5));
  return { name: name.replace(/\s*\(.*?\)\s*/g, '').trim().slice(0, 30), bonus: Number(hit[1]), damage: dmg[1].replace(/\s+/g, ''), range: squares };
}

function multiattackCount(text) {
  const words = { two: 2, three: 3, four: 4 };
  const m = untag(text).match(/makes\s+(two|three|four|\d)\b/i);
  return m ? words[m[1].toLowerCase()] || Number(m[1]) || 1 : 1;
}

function toolsMonster(m) {
  if (!m?.name) return null;
  const acRaw = Array.isArray(m.ac) ? m.ac[0] : m.ac;
  const ac = typeof acRaw === 'object' ? acRaw?.ac : acRaw;
  const hp = m.hp?.average ?? m.hp;
  const speed = typeof m.speed === 'object' ? m.speed.walk?.number ?? m.speed.walk : m.speed;
  const actions = Array.isArray(m.action) ? m.action : [];
  const attacks = actions.map((a) => attackFromText(untag(a.name || ''), flatten(a.entries))).filter(Boolean);
  const multi = actions.find((a) => /multiattack/i.test(a.name || ''));
  if (multi && attacks[0]) attacks[0].count = Math.min(4, multiattackCount(flatten(multi.entries)));
  const lines = [];
  for (const [label, list] of [['Traits', m.trait], ['Actions', m.action], ['Bonus actions', m.bonus], ['Reactions', m.reaction], ['Legendary actions', m.legendary]]) {
    if (Array.isArray(list) && list.length) lines.push(`${label}:`, ...list.map((e) => flatten(e)));
  }
  const type = typeof m.type === 'object' ? m.type?.type : m.type;
  return {
    name: m.name, cr: m.cr, ac, hp, speed, size: SIZE[(Array.isArray(m.size) ? m.size[0] : m.size) || 'M'] || 1,
    initMod: mod(m.dex), attacks, type: [Array.isArray(m.size) ? { T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan' }[m.size[0]] : '', type].filter(Boolean).join(' '),
    text: `${ABS.map((k) => `${k.toUpperCase()} ${m[k] ?? 10}`).join('  ')}\n${lines.join('\n')}`,
  };
}

function toolsSpell(s) {
  if (!s?.name) return null;
  const time = Array.isArray(s.time) && s.time[0] ? `${s.time[0].number} ${s.time[0].unit}` : '';
  const range = s.range?.distance ? `${s.range.distance.amount ?? ''} ${s.range.distance.type}`.trim() : s.range?.type || '';
  const comps = s.components ? Object.keys(s.components).map((k) => k.toUpperCase()).join(', ') : '';
  const dur = Array.isArray(s.duration) && s.duration[0] ? (s.duration[0].duration ? `${s.duration[0].duration.amount} ${s.duration[0].duration.type}` : s.duration[0].type) : '';
  const schools = { A: 'Abjuration', C: 'Conjuration', D: 'Divination', E: 'Enchantment', V: 'Evocation', I: 'Illusion', N: 'Necromancy', T: 'Transmutation' };
  return { name: s.name, level: s.level, school: schools[s.school] || s.school || '', time, range, components: comps, duration: dur, text: [flatten(s.entries), flatten(s.entriesHigherLevel)].filter(Boolean).join('\n') };
}

function toolsItem(i) {
  if (!i?.name) return null;
  return { name: i.name, rarity: i.rarity && i.rarity !== 'none' ? i.rarity : '', type: typeof i.type === 'string' ? i.type.split('|')[0] : '', text: flatten(i.entries) || flatten(i.additionalEntries) };
}

function toolsTable(t) {
  const rows = (t.rows || []).map((r) => (Array.isArray(r) ? r.map((c) => flatten(c)).filter(Boolean).slice(-1)[0] : flatten(r)));
  return { name: t.name || t.caption, rows };
}

function foundryMonster(d) {
  const sys = d.system || d.data;
  if (!sys?.attributes) return null;
  const cr = parseCr(sys.details?.cr);
  const prof = profForCr(cr);
  const mods = Object.fromEntries(ABS.map((k) => [k, mod(sys.abilities?.[k]?.value)]));
  const items = Array.isArray(d.items) ? d.items : [];
  const attacks = items.filter((i) => i.type === 'weapon').slice(0, 4).map((w) => {
    const ws = w.system || w.data || {};
    const part = ws.damage?.parts?.[0]?.[0] || (ws.damage?.base ? `${ws.damage.base.number || 1}d${ws.damage.base.denomination || 6}` : '');
    const dice = String(part).match(/\d+d\d+/)?.[0];
    if (!dice) return null;
    const ranged = /^r/.test(ws.actionType || '') || /bow|crossbow|sling|javelin|dart/i.test(w.name);
    const ab = ws.ability && ABS.includes(ws.ability) ? ws.ability : ranged ? 'dex' : mods.dex > mods.str && ws.properties?.fin ? 'dex' : 'str';
    const m = mods[ab];
    return { name: w.name, bonus: m + prof + (Number(ws.attackBonus) || 0), damage: m ? `${dice}${m > 0 ? '+' : ''}${m}` : dice, range: Math.max(1, Math.round((Number(ws.range?.value) || (ranged ? 80 : 5)) / 5)) };
  }).filter(Boolean);
  const bio = String(sys.details?.biography?.value || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    name: d.name, cr,
    hp: sys.attributes.hp?.max ?? sys.attributes.hp?.value,
    ac: sys.attributes.ac?.flat ?? sys.attributes.ac?.value,
    speed: sys.attributes.movement?.walk,
    initMod: mods.dex,
    size: { tiny: 1, sm: 1, med: 1, lg: 2, huge: 3, grg: 4 }[sys.traits?.size] || 1,
    attacks, type: typeof sys.details?.type === 'object' ? sys.details.type?.value : sys.details?.type,
    text: [ABS.map((k) => `${k.toUpperCase()} ${sys.abilities?.[k]?.value ?? 10}`).join('  '), items.filter((i) => i.type === 'feat').map((i) => i.name).join(', '), bio].filter(Boolean).join('\n'),
  };
}

// ---------------------------------------------------------------- text
/** One or more stat blocks pasted from a book or PDF. */
export function statBlocksFromText(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const starts = [];
  lines.forEach((l, i) => /^\s*Armou?r Class\b/i.test(l) && starts.push(i));
  const out = [];
  starts.forEach((acLine, k) => {
    // the name sits above the "Medium humanoid, neutral" line, above Armor Class
    let top = acLine - 1;
    while (top > 0 && !lines[top].trim()) top--;
    const typeLine = /^(tiny|small|medium|large|huge|gargantuan)\b/i.test(lines[top]?.trim() || '') ? top : -1;
    let nameLine = typeLine >= 0 ? typeLine - 1 : top;
    while (nameLine > 0 && !lines[nameLine].trim()) nameLine--;
    const end = k + 1 < starts.length ? starts[k + 1] - 2 : lines.length;
    const block = lines.slice(acLine, Math.max(acLine + 1, end)).join('\n');
    const name = (lines[nameLine] || '').trim();
    if (!name || name.length > 50) return;
    const num = (re) => Number(block.match(re)?.[1]);
    const size = (lines[typeLine] || '').match(/^(tiny|small|medium|large|huge|gargantuan)/i)?.[1]?.toLowerCase();
    const scores = block.match(/STR\s+DEX\s+CON\s+INT\s+WIS\s+CHA\s*\n?\s*([\s\S]{0,120})/i)?.[1].match(/\b\d{1,2}\b(?!\))/g);
    const dex = scores?.length >= 6 ? Number(scores[1]) : Number(block.match(/\bDEX\s+(\d+)/i)?.[1]) || 10;
    const crM = block.match(/Challenge\s+(\d+(?:\/\d+)?)/i) || block.match(/\bCR\s+(\d+(?:\/\d+)?)/i);
    const actionsAt = block.search(/^\s*Actions\s*$/im);
    const actionText = actionsAt >= 0 ? block.slice(actionsAt) : block;
    const attacks = [];
    const re = /(^|\n)\s*([A-Z][\w' ()/-]{1,40})\.\s+(?:Melee|Ranged|Melee or Ranged)\s+(?:Weapon|Spell)?\s*Attack(?: Roll)?:?([\s\S]*?)(?=\n\s*[A-Z][\w' ()/-]{1,40}\.\s|\n\s*(?:Reactions|Legendary Actions|Bonus Actions)\s*\n|$)/g;
    let m;
    while ((m = re.exec(actionText)) && attacks.length < 6) {
      const a = attackFromText(m[2], m[3]);
      if (a) attacks.push(a);
    }
    const multi = actionText.match(/Multiattack\.([^\n]+)/i);
    if (multi && attacks[0]) attacks[0].count = Math.min(4, multiattackCount(multi[1]));
    out.push({
      name, cr: crM?.[1] ?? 0,
      ac: num(/Armou?r Class\s+(\d+)/i), hp: num(/Hit Points\s+(\d+)/i), speed: num(/Speed\s+(\d+)/i) || 30,
      size: { tiny: 1, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4 }[size] || 1,
      initMod: mod(dex), attacks,
      type: (lines[typeLine] || '').trim().slice(0, 40),
      text: block.trim(),
    });
  });
  return out;
}

/** "d6 / 1. Something / 2. Something else" -> a random table */
export function tableFromText(text, name) {
  const lines = text.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  let title = name;
  if (lines[0] && !/^(\d+|d\d+)/i.test(lines[0])) title = lines.shift().replace(/^#+\s*/, '');
  if (/^d\d+\b/i.test(lines[0] || '')) {
    const head = lines.shift();
    if (!title) title = head;
  }
  const rows = [];
  for (const l of lines) {
    const m = l.match(/^(\d+)(?:\s*[-–]\s*(\d+))?\s*[.):|-]?\s+(.+)$/);
    if (!m) continue;
    const from = Number(m[1]);
    const to = Number(m[2] || m[1]);
    // "1-3 Goblins" means three chances out of the die
    for (let k = from; k <= Math.min(to, from + 99); k++) rows.push(m[3]);
  }
  return rows.length >= 2 ? { name: title || 'Random table', rows } : null;
}

/** Split a book or notes into searchable sections by their headings. */
export function docsFromText(text, title = 'Notes') {
  const lines = text.replace(/\r/g, '').split('\n');
  const docs = [];
  let cur = { title, lines: [] };
  const push = () => {
    const body = cur.lines.join('\n').trim();
    if (body) {
      // keep each section a readable size
      for (let k = 0; k < body.length; k += LIMITS.docText) docs.push({ title: k ? `${cur.title} (cont.)` : cur.title, text: body.slice(k, k + LIMITS.docText) });
    }
  };
  for (const l of lines) {
    const h = l.match(/^#{1,3}\s+(.+)/) || (l.length < 60 && l.length > 2 && /^[A-Z][A-Z0-9 ,'’:&-]+$/.test(l.trim()) && l.trim().split(' ').length <= 8 ? [null, l.trim()] : null);
    if (h) {
      push();
      cur = { title: h[1].trim().replace(/\b([A-Z])([A-Z]+)\b/g, (_, a, b) => a + b.toLowerCase()), lines: [] };
    } else cur.lines.push(l);
  }
  push();
  return docs.slice(0, LIMITS.docs);
}

// ---------------------------------------------------------------- searching
const STOP = new Set('the a an and or of to in on for is are do does how what when can i you my with at by it be as if from your this that which'.split(' '));
const words = (s) => String(s).toLowerCase().match(/[a-z0-9']+/g)?.filter((w) => w.length > 1 && !STOP.has(w)) || [];

/** Best matches across a table's library, for the search box and the Rules Sage. */
export function searchLibrary(packs, query, limit = 8) {
  const q = words(query);
  if (!q.length) return [];
  const hits = [];
  for (const p of packs || []) {
    const kinds = [['monsters', 'monster', (m) => m.name, (m) => m.text || ''], ['spells', 'spell', (s) => s.name, (s) => s.text], ['items', 'item', (i) => i.name, (i) => i.text], ['tables', 'table', (t) => t.name, (t) => t.rows.join(' ')], ['docs', 'doc', (d) => d.title, (d) => d.text]];
    for (const [key, kind, nameOf, textOf] of kinds) {
      for (const e of p[key] || []) {
        const name = nameOf(e).toLowerCase();
        const body = textOf(e).toLowerCase();
        let score = 0;
        for (const w of q) {
          if (name.includes(w)) score += 6;
          const n = body.split(w).length - 1;
          if (n) score += Math.min(4, 1 + Math.log2(n));
        }
        if (name === query.trim().toLowerCase()) score += 20;
        if (score >= Math.min(4, q.length)) hits.push({ kind, pack: p.name, packId: p.id, name: nameOf(e), entry: e, score });
      }
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** The most relevant few hundred characters of a long text, for a quick answer. */
export function excerpt(text, query, size = 700) {
  const q = words(query);
  const lower = text.toLowerCase();
  let at = 0;
  let best = -1;
  for (let i = 0; i < lower.length; i += 120) {
    const win = lower.slice(i, i + size);
    const s = q.reduce((n, w) => n + (win.includes(w) ? 1 : 0), 0);
    if (s > best) {
      best = s;
      at = i;
    }
  }
  const start = Math.max(0, lower.lastIndexOf('\n', at) + 1);
  return (start > 0 ? '…' : '') + text.slice(start, start + size).trim() + (start + size < text.length ? '…' : '');
}
