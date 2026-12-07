// The Rules Sage: answers rules questions at the table.
// With Anthropic credentials it asks Claude, grounded in the built-in SRD notes.
// Without them it answers straight from those notes, so it always says something useful.
import Anthropic from '@anthropic-ai/sdk';
import { searchRules } from '../public/js/shared/rules.js';
import { searchLibrary, excerpt } from '../public/js/shared/packs.js';
import { brainEnabled } from './brain.js';

const MODEL = process.env.AI_MODEL || 'claude-opus-5-5';
let client = null;
let disabledUntil = 0;

const SYSTEM = `You are the Rules Sage, a friendly rules helper inside a virtual tabletop for 5th-edition fantasy roleplaying games.
Answer the player's or Game Master's question using the 5e System Reference Document (SRD 5.1) rules.
- Be short and practical: 2 to 6 sentences, plain words, the actual numbers they need.
- If the answer depends on something only the Game Master decides, say so briefly and give a sensible default.
- The table may have imported its own books and notes. When passages from them are given, prefer them and say which book they came from.
- If the question is about content outside the SRD and no passage covers it, say you only know the core rules (and anything the table imported) and give the closest core rule.
- If they ask for ideas (an NPC, a riddle, a description), help creatively and keep it brief.
- No markdown headings. You may use short bullet points.`;

const passage = (h, q) => {
  const e = h.entry;
  const body = h.kind === 'doc' ? excerpt(e.text, q, 600) : h.kind === 'table' ? e.rows.slice(0, 12).join(' / ') : (e.text || '').slice(0, 600);
  return { title: `${h.name} (${h.pack})`, text: body };
};

function local(question, library = []) {
  const mine = searchLibrary(library, question, 2).map((h) => passage(h, question));
  const hits = mine.length ? mine : searchRules(question, 2);
  if (!hits.length) return { text: "I couldn't find that in my rule notes. Try different words, like \"grapple\", \"cover\", \"death saves\" or a condition name.", source: 'notes' };
  return { text: hits.map((h) => `**${h.title}.** ${h.text}`).join('\n\n'), source: 'notes' };
}

/** Resolves to { text, source: 'claude' | 'notes' } */
export async function askSage(question, library = []) {
  if (!brainEnabled() || Date.now() < disabledUntil) return local(question, library);
  const notes = [...searchLibrary(library, question, 4).map((h) => passage(h, question)), ...searchRules(question, 3)];
  const grounding = notes.length ? `\n\nRelevant rule notes from the table's reference:\n${notes.map((n) => `- ${n.title}: ${n.text}`).join('\n')}` : '';
  try {
    client ??= new Anthropic({ timeout: 45_000, maxRetries: 1 });
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: `${question}${grounding}` }],
    });
    if (res.stop_reason === 'refusal') return local(question, library);
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    return text ? { text: text.slice(0, 2500), source: 'claude' } : local(question);
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) disabledUntil = Date.now() + 10 * 60_000;
    else if (err instanceof Anthropic.RateLimitError) disabledUntil = Date.now() + 30_000;
    console.warn('[sage] Claude call failed, answering from notes:', err.message);
    return local(question, library);
  }
}
