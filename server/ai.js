// Runs AI-controlled turns on a live table: walks the creature step by step,
// rolls its attacks in chat, and moves initiative along.
import { runTurn, planOptions, narrate, sideOf, alive, fightOver, attacksOf } from '../public/js/shared/combat.js';
import { chooseWithClaude, brainEnabled } from './brain.js';
import { save } from './rooms.js';

const busy = new Set();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PACE = Number(process.env.AI_PACE_MS ?? 650);

export function aiControls(room, token) {
  const ai = room.ai || {};
  const side = sideOf(token);
  return (side === 'enemy' && ai.enemies) || (side === 'party' && ai.party);
}

export function advanceTurn(room) {
  const init = room.initiative;
  if (!init.entries.length) return;
  init.turn += 1;
  if (init.turn >= init.entries.length) {
    init.turn = 0;
    init.round += 1;
  }
}

/** Keep taking AI turns until it's a human's turn, combat ends, or something changes. */
export async function maybeRunAI(room, b) {
  if (busy.has(room.code)) return;
  busy.add(room.code);
  try {
    for (let guard = 0; guard < 400; guard++) {
      const init = room.initiative;
      if (!init.active || !init.entries.length) break;
      const scene = room.scenes[room.activeScene];
      const entry = init.entries[init.turn];
      const token = scene?.tokens[entry?.tokenId];
      const tokens = combatants(room, scene);
      const result = fightOver(tokens);
      if (result === 'party' || result === 'enemy') {
        endFight(room, result, b);
        break;
      }
      // dead monsters and missing tokens are skipped automatically
      const skip = !token || (sideOf(token) !== 'party' && !alive(token));
      if (!skip && !aiControls(room, token)) break;
      if (!skip) await takeTurn(room, scene, token, b);
      if (!room.initiative.active || room.initiative !== init) break;
      const after = fightOver(combatants(room, scene));
      if (after === 'party' || after === 'enemy') {
        endFight(room, after, b);
        break;
      }
      advanceTurn(room);
      b.startTurn?.(room);
      b.sendInitiative(room);
      save(room);
      if (!skip) await sleep(PACE);
    }
  } catch (err) {
    console.error('AI turn failed', err);
  } finally {
    busy.delete(room.code);
  }
}

/** Only the creatures in the turn order count when deciding if the fight is over. */
function combatants(room, scene) {
  const ids = new Set(room.initiative.entries.map((e) => e.tokenId));
  return Object.values(scene.tokens).filter((t) => ids.has(t.id));
}

function endFight(room, winner, b) {
  room.initiative.active = false;
  const watching = room.ai?.party;
  if (room.ai) room.ai.party = false;
  b.sendInitiative(room);
  b.pushChat(room, {
    from: 'narrator',
    name: 'Narrator',
    text: winner === 'party'
      ? `Victory! The last foe falls after ${room.initiative.round} round${room.initiative.round === 1 ? '' : 's'}.`
      : 'The party has fallen… The darkness claims another band of heroes.',
    big: true,
  });
  if (watching) b.pushChat(room, { from: 'system', name: 'Table', text: 'Simulation finished. The party is back under your control.' });
  save(room);
}

async function takeTurn(room, scene, actor, b) {
  const tokens = Object.values(scene.tokens);
  const byId = (id) => scene.tokens[id];
  let choose = null;
  let line = '';
  if (sideOf(actor) === 'enemy' && brainEnabled() && alive(actor)) {
    const { options } = planOptions(actor, tokens, scene.map);
    const pick = await chooseWithClaude(actor, options, tokens, sideOf);
    if (pick) {
      line = pick.line;
      choose = (opts) => opts[pick.index];
    }
  }
  const before = new Map(tokens.map((t) => [t.id, { hp: t.hp, hidden: t.hidden }]));
  const events = runTurn(actor, tokens, scene.map, undefined, choose);
  if (line) b.pushChat(room, { from: 'narrator', name: actor.name, color: actor.color, text: `“${line}”`, gmOnly: actor.hidden });

  for (const ev of events) {
    if (ev.type === 'move') {
      const end = { x: actor.x, y: actor.y };
      for (const step of ev.path) {
        b.emitToken(room, scene.id, { ...actor, x: step.x, y: step.y });
        await sleep(140);
      }
      Object.assign(actor, end);
      b.emitToken(room, scene.id, actor);
    }
    if (ev.type === 'attack' || ev.type === 'heal') {
      // an attack gives away a hidden creature
      if (actor.hidden) {
        actor.hidden = false;
        b.emitToken(room, scene.id, actor, true);
      }
      const target = byId(ev.targetId);
      const attack = attacksOf(actor).find((a) => a.name === ev.name);
      if (ev.type === 'attack') {
        b.pushChat(room, { from: 'ai', name: actor.name, color: actor.color, label: `${ev.name} vs ${target.name} (AC ${target.ac})`, roll: ev.toHit, dmg: ev.dmgRoll ? { total: ev.damage, expression: ev.dmgRoll.expression } : null, hit: ev.hit });
      }
      const text = narrate(ev, byId);
      if (text) b.pushChat(room, { from: 'narrator', name: 'Narrator', text });
      if (ev.damage) b.afterHurt?.(room, target, ev.damage);
      b.emitToken(room, scene.id, target, before.get(target.id)?.hidden);
      if (attack?.uses !== undefined) b.emitToken(room, scene.id, actor);
      await sleep(PACE);
    }
    if (ev.type === 'skip' && ev.reason !== 'down') {
      const text = narrate(ev, byId);
      if (text) b.pushChat(room, { from: 'narrator', name: 'Narrator', text });
    }
    if (ev.type === 'move' && ev.flee) b.pushChat(room, { from: 'narrator', name: 'Narrator', text: narrate(ev, byId) });
  }
  save(room);
}
