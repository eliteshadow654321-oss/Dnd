// Session recaps: a summary of what happened at the table, built from the chat log.
// Always works without AI. If the GM turns it on and the server has a Claude key,
// Claude writes it as a short story instead, grounded in the same log.
import Anthropic from '@anthropic-ai/sdk';
import { brainEnabled } from './brain.js';

const MODEL = process.env.AI_MODEL || 'claude-opus-5-5';
let client = null;

/** Chat messages everyone could see, from a point in time. */
export function publicLog(room, since = 0) {
  return (room.chat || []).filter((m) => m.ts >= since && !m.gmOnly && !m.to && !m.toList && m.from !== 'sage');
}

const line = (m) => {
  if (m.roll) return `${m.name} rolled ${m.label || m.roll.expression}: ${m.roll.total}${m.roll.crit === 'success' ? ' (natural 20!)' : m.roll.crit === 'fail' ? ' (natural 1)' : ''}${m.hit === true ? ', a hit' : m.hit === false ? ', a miss' : ''}${m.dmg ? ` for ${m.dmg.total} damage` : ''}`;
  if (m.text) return `${m.from === 'narrator' ? '' : `${m.name}: `}${m.text}`;
  return '';
};

/** A plain recap with no AI: who did what, the big moments, and how it ended. */
export function localRecap(room, since = 0, now = Date.now()) {
  const log = publicLog(room, since);
  if (!log.length) return null;
  const mins = Math.max(1, Math.round((now - (since || log[0].ts)) / 60000));
  const who = new Map();
  const bullets = [];
  const crits = [];
  const fumbles = [];
  const spells = new Map();
  let downed = [];
  let fights = 0;
  for (const m of log) {
    if (m.from !== 'narrator' && m.from !== 'ai' && m.name) who.set(m.name, (who.get(m.name) || 0) + 1);
    const t = m.text || '';
    if (m.roll?.crit === 'success' && m.label) crits.push(`${m.name} (${m.label})`);
    if (m.roll?.crit === 'fail' && m.label && !/death save/i.test(m.label)) fumbles.push(`${m.name} (${m.label})`);
    const cast = /^(.+?) casts (.+?)(?: with|\.)/.exec(t);
    if (cast) spells.set(cast[2], (spells.get(cast[2]) || 0) + 1);
    if (/initiative/i.test(m.label || '') && !/initiative/i.test(log[log.indexOf(m) - 1]?.label || '')) fights += 1;
    if (/\b(falls|is down|drops to 0|is defeated|dies)\b/i.test(t)) downed.push(t.replace(/\s+/g, ' ').slice(0, 140));
    if (/takes a long rest/.test(t)) bullets.push(`${m.name} took a long rest.`);
    if (m.big && t && m.from === 'narrator') bullets.push(t.slice(0, 160));
    if (m.handout && t) bullets.push(t.slice(0, 160));
  }
  downed = [...new Set(downed)].slice(-6);
  const parts = [];
  parts.push(`About ${mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins} minutes`} of play${who.size ? ` with ${[...who.keys()].slice(0, 8).join(', ')}` : ''}.`);
  if (fights) parts.push(`${fights} fight${fights > 1 ? 's' : ''} broke out.`);
  const out = [parts.join(' ')];
  if (downed.length) out.push(`Who fell:\n${downed.map((d) => `• ${d}`).join('\n')}`);
  if (crits.length) out.push(`Natural 20s: ${[...new Set(crits)].slice(0, 8).join(', ')}.`);
  if (fumbles.length) out.push(`Natural 1s: ${[...new Set(fumbles)].slice(0, 6).join(', ')}.`);
  if (spells.size) out.push(`Spells cast: ${[...spells].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(', ')}.`);
  if (bullets.length) out.push([...new Set(bullets)].slice(-8).map((b) => `• ${b}`).join('\n'));
  const lastWords = log.filter((m) => m.text && m.from !== 'narrator').slice(-3).map((m) => `${m.name}: “${m.text.slice(0, 120)}”`);
  if (lastWords.length) out.push(`Last words at the table:\n${lastWords.join('\n')}`);
  return out.join('\n\n');
}

const SYSTEM = `You write short session recaps for a Dungeons & Dragons group, from their virtual tabletop's chat log.
Write 2 to 4 short paragraphs in past tense, like a "previously on" for the next session: where the party went, who they fought or talked to, the big moments (critical hits, close calls, spells that changed a fight), and how the session ended. Use the characters' names. Only include things the log supports; don't invent events. No game numbers unless they make a moment. Plain text, no headings.`;

/** Resolves to { text, source: 'claude' | 'summary' } or null when nothing happened. */
export async function writeRecap(room, { since = 0, ai = false } = {}) {
  const plain = localRecap(room, since);
  if (!plain) return null;
  if (!ai || !brainEnabled()) return { text: plain, source: 'summary' };
  const log = publicLog(room, since).map(line).filter(Boolean);
  let transcript = log.join('\n');
  if (transcript.length > 40_000) transcript = transcript.slice(-40_000);
  try {
    client ??= new Anthropic({ timeout: 60_000, maxRetries: 1 });
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 4000,
      system: SYSTEM,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: `Chat log of tonight's session:\n\n${transcript}` }],
    });
    if (res.stop_reason === 'refusal') return { text: plain, source: 'summary' };
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    return text ? { text: text.slice(0, 6000), source: 'claude' } : { text: plain, source: 'summary' };
  } catch (err) {
    console.warn('[recap] Claude call failed, using the plain summary:', err.message);
    return { text: plain, source: 'summary' };
  }
}
