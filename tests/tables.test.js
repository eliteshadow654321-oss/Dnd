import test from 'node:test';
import assert from 'node:assert/strict';
import { rateEncounter, loot, npc, names } from '../public/js/shared/tables.js';

test('encounter math follows the 5e thresholds and group multiplier', () => {
  // 4 level-1 heroes vs 4 goblins: 200 XP x2 = 400 adjusted, deadly threshold 400
  const r = rateEncounter([{ cr: 0.25, count: 4 }], { level: 1, size: 4 });
  assert.equal(r.xp, 200);
  assert.equal(r.adjusted, 400);
  assert.equal(r.rating, 'Deadly');
  assert.equal(r.xpEach, 50);
  assert.equal(rateEncounter([{ cr: 0.125, count: 1 }], { level: 3, size: 4 }).rating, 'Trivial');
  assert.equal(rateEncounter([{ cr: 2, count: 1 }], { level: 3, size: 4 }).rating, 'Easy');
  assert.equal(rateEncounter([{ cr: 2, count: 2 }], { level: 3, size: 4 }).rating, 'Hard');
});

test('generators always return something usable', () => {
  for (let i = 0; i < 50; i++) {
    const n = npc();
    assert.ok(n.name && n.job && n.want);
    for (const tier of ['low', 'mid', 'high']) assert.ok(Object.keys(loot(tier).coins).length);
    for (const k of ['people', 'tavern', 'shop', 'place']) assert.ok(names(k).length >= 3);
  }
});
