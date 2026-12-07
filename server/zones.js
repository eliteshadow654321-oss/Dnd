// Zones full of life: NPCs wander inside the GM's zone, mutter to themselves when
// heroes walk by, and talk back when spoken to (Claude when a key is set, canned lines otherwise).
import Anthropic from '@anthropic-ai/sdk';
import { ZONE_THEMES, zonePersona, zoneCells, randomBark, cannedReply } from '../public/js/shared/zones.js';
import { brainEnabled } from './brain.js';
import { newId } from './rooms.js';

const MODEL = process.env.AI_MODEL || 'claude-opus-5-5';
let client = null;
let disabledUntil = 0;

export function occupied(scene, exceptId) {
  const taken = new Set();
  for (const t of Object.values(scene.tokens)) {
    if (t.id === exceptId) continue;
    const size = Math.max(1, Math.round(t.size || 1));
    for (let oy = 0; oy < size; oy++) for (let ox = 0; ox < size; ox++) taken.add((t.y + oy) * scene.map.w + t.x + ox);
  }
  return taken;
}

/** Create a zone and its NPCs. Returns { zone, tokens } or { error }. */
export function createZone(scene, spec) {
  const theme = ZONE_THEMES[spec.theme] ? spec.theme : 'townsfolk';
  const zone = { id: newId('z'), name: spec.name || ZONE_THEMES[theme].label, shape: spec.shape, theme, color: ZONE_THEMES[theme].color };
  if (spec.shape === 'lasso') zone.pts = spec.pts;
  else {
    zone.a = spec.a;
    zone.b = spec.b;
  }
  zone.cells = zoneCells(scene.map, zone);
  if (!zone.cells.length) return { error: 'That zone has no open floor for people to walk on.' };
  const taken = occupied(scene);
  const free = zone.cells.filter((i) => !taken.has(i));
  const count = Math.min(spec.count, free.length);
  if (!count) return { error: 'That zone is already full.' };
  const tokens = [];
  for (let k = 0; k < count; k++) {
    const i = free.splice(Math.floor(Math.random() * free.length), 1)[0];
    const persona = zonePersona(theme);
    tokens.push({
      id: newId('t'), name: persona.name, kind: 'npc', side: 'neutral', owner: null, hidden: false,
      x: i % scene.map.w, y: Math.floor(i / scene.map.w), size: 1, color: shade(zone.color, k), img: null,
      hp: 4, maxHp: 4, tempHp: 0, ac: 10, initMod: 0, speed: 30, attacks: [], conditions: [],
      zoneId: zone.id, persona,
    });
  }
  return { zone, tokens };
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = 0.8 + ((k * 37) % 40) / 100;
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, '0')).join('')}`;
}

/** One wander step for every zone NPC in a scene. Returns tokens that moved and barks to show. */
export function wanderTick(scene, now = Date.now(), inFight = new Set(), r = Math.random) {
  const moved = [];
  const barks = [];
  const zones = scene.zones || [];
  if (!zones.length) return { moved, barks };
  const heroes = Object.values(scene.tokens).filter((t) => t.kind === 'pc' || t.owner);
  for (const zone of zones) {
    const cells = new Set(zone.cells);
    for (const t of Object.values(scene.tokens)) {
      if (t.zoneId !== zone.id || t.hp <= 0 || inFight.has(t.id) || (t.talkingUntil || 0) > now) continue;
      if ((t.conditions || []).some((c) => ['paralyzed', 'stunned', 'unconscious', 'restrained', 'grappled', 'petrified'].includes(c))) continue;
      if (r() < 0.4) {
        const taken = occupied(scene, t.id);
        const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]
          .map(([dx, dy]) => ({ x: t.x + dx, y: t.y + dy }))
          .filter((p) => p.x >= 0 && p.y >= 0 && p.x < scene.map.w && p.y < scene.map.h)
          .filter((p) => cells.has(p.y * scene.map.w + p.x) && !taken.has(p.y * scene.map.w + p.x));
        if (steps.length) {
          const p = steps[Math.floor(r() * steps.length)];
          t.x = p.x;
          t.y = p.y;
          moved.push(t);
        }
      }
      const near = heroes.some((h) => Math.max(Math.abs(h.x - t.x), Math.abs(h.y - t.y)) <= 6);
      if (near && r() < 0.025 && now - (t.lastBark || 0) > 15000) {
        t.lastBark = now;
        barks.push({ id: t.id, text: randomBark(t.persona?.theme, r) });
      }
    }
  }
  return { moved, barks };
}

/** Recompute where a zone's people may walk (after the map changes). */
export function refreshZones(scene) {
  for (const z of scene.zones || []) z.cells = zoneCells(scene.map, z);
}

const SYSTEM = (p) => `You are role-playing one non-player character in a fantasy tabletop roleplaying game. Stay fully in character and never mention being an AI or a game.
Who you are: ${p.name}, a ${p.race} ${p.job}. Look: ${p.look}. Manner: you ${p.manner}. Secret motivation: you ${p.want}. A rumor you know: ${p.rumor}
Rules:
- Reply in 1 to 3 short sentences of spoken dialogue. You may add one brief action in *asterisks*.
- Speak in your manner. You are an ordinary person, not a quest dispenser; be helpful only as far as your character would be.
- Don't reveal your secret motivation unless the heroes earn your trust or pressure you well.
- Never take actions for the players or decide outcomes of dice rolls. Keep it suitable for a general audience.`;

/** NPC's reply to a hero. history: [{who, text}] most recent last. */
export async function npcReply(persona, history, speaker, said) {
  if (!brainEnabled() || Date.now() < disabledUntil) return cannedReply(persona, said);
  const transcript = history.slice(-8).map((h) => `${h.who}: ${h.text}`).join('\n');
  try {
    client ??= new Anthropic({ timeout: 25_000, maxRetries: 1 });
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 1500,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM(persona),
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: `${transcript ? `Conversation so far:\n${transcript}\n\n` : ''}${speaker} says to you: "${said}"\n\nYour reply:` }],
    });
    if (res.stop_reason === 'refusal') return cannedReply(persona, said);
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join(' ').trim().replace(/^"|"$/g, '');
    return text ? text.slice(0, 600) : cannedReply(persona, said);
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) disabledUntil = Date.now() + 10 * 60_000;
    else if (err instanceof Anthropic.RateLimitError) disabledUntil = Date.now() + 30_000;
    console.warn('[npc] Claude call failed, using a canned line:', err.message);
    return cannedReply(persona, said);
  }
}
