// Optional Claude "brain" for monsters. When the server has Anthropic credentials,
// Claude picks each enemy's move from the legal options the rules engine found,
// and gives it a line of in-character flavor. Without credentials (or if a call is
// slow or fails) the built-in tactical AI decides instead, so play never stalls.
import Anthropic from '@anthropic-ai/sdk';

const MODEL = process.env.AI_MODEL || 'claude-opus-5-5';
let client = null;
let disabledUntil = 0;

export function brainEnabled() {
  if (process.env.AI_BRAIN === 'off') return false;
  return !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.AI_BRAIN === 'on');
}

function getClient() {
  client ??= new Anthropic({ timeout: 20_000, maxRetries: 1 });
  return client;
}

const SYSTEM = `You control the monsters in a Dungeons & Dragons 5e battle on a virtual tabletop.
Each turn you get the acting creature, the battlefield, and a numbered list of legal options the rules engine already worked out (moves, attacks, heals). Pick the option this creature would really choose, playing to its nature: animals go for the weakest prey, cunning goblins and bandits use cover and gang up, mindless undead lumber at the nearest foe, brutes smash whatever hurt them. Play to win but stay in character; a creature fleeing when badly hurt is fine.
Also write "line": one short, vivid sentence (max 20 words) of narration or a battle cry, present tense, no game numbers.`;

const SCHEMA = {
  type: 'object',
  properties: {
    option: { type: 'integer', description: 'Index of the chosen option' },
    line: { type: 'string', description: 'One short sentence of narration' },
  },
  required: ['option', 'line'],
  additionalProperties: false,
};

function describe(t, actor) {
  const hp = t.maxHp ? `${Math.max(0, t.hp)}/${t.maxHp} HP` : `${t.hp} HP`;
  const where = `at (${t.x},${t.y})`;
  const conds = t.conditions?.length ? `, ${t.conditions.join(', ')}` : '';
  const dist = actor ? `, ${Math.max(Math.abs(t.x - actor.x), Math.abs(t.y - actor.y)) * 5} ft away` : '';
  return `${t.name} (${hp}, AC ${t.ac}${conds}) ${where}${dist}`;
}

/** Ask Claude to choose. Resolves to {index, line} or null (use the built-in AI). */
export async function chooseWithClaude(actor, options, tokens, sideOf) {
  if (!brainEnabled() || Date.now() < disabledUntil || options.length < 2) return null;
  const allies = tokens.filter((t) => t.id !== actor.id && sideOf(t) === sideOf(actor) && t.hp > 0);
  const foes = tokens.filter((t) => sideOf(t) !== sideOf(actor) && sideOf(t) !== 'neutral');
  const prompt = [
    `Acting creature: ${describe(actor)}. Attacks: ${(actor.attacks || []).map((a) => `${a.name} (+${a.bonus}, ${a.damage}, ${a.range > 1 ? `${a.range * 5} ft range` : 'melee'})`).join('; ') || 'basic strike'}.`,
    `Allies: ${allies.map((t) => describe(t, actor)).join('; ') || 'none left'}.`,
    `Enemies: ${foes.map((t) => describe(t, actor)).join('; ')}.`,
    'Options:',
    ...options.slice(0, 12).map((o, i) => `${i}. ${o.label}${o.to && (o.to.d ?? 0) > 0 ? ` (moving ${o.to.d * 5} ft)` : ''}`),
  ].join('\n');
  try {
    const res = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: prompt }],
    });
    if (res.stop_reason === 'refusal') return null;
    const text = res.content.find((b) => b.type === 'text')?.text;
    const out = JSON.parse(text || '{}');
    const index = Number.isInteger(out.option) && out.option >= 0 && out.option < Math.min(12, options.length) ? out.option : 0;
    return { index, line: typeof out.line === 'string' ? out.line.slice(0, 200) : '' };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      console.warn('[brain] Claude credentials were rejected; using the built-in AI.');
      disabledUntil = Date.now() + 10 * 60_000;
    } else if (err instanceof Anthropic.RateLimitError) {
      disabledUntil = Date.now() + 30_000;
    } else {
      console.warn('[brain] Claude call failed, using the built-in AI:', err.message);
    }
    return null;
  }
}
