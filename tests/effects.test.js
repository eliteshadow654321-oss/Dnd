import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveArea, concentrationCheck, startConcentration, tickEffects, addEffect, spellDuration, spellSave, saveMod, tokenInCells } from '../public/js/shared/effects.js';
import { spellByName } from '../public/js/shared/spells.js';

const fixed = (n) => (expr) => ({ total: /^1d20/.test(expr) ? n + Number((/[+-]\d+$/.exec(expr) || [0])[0]) : 20, expression: expr });

test('area saves: half damage on a success, conditions on a failure, paralyzed fail Dex outright', () => {
  const a = { id: 'a', name: 'Goblin', hp: 30, initMod: 2 };
  const b = { id: 'b', name: 'Orc', hp: 30, initMod: 1, conditions: ['paralyzed'] };
  const r = resolveArea([a, b], { save: 'dex', dc: 13, damage: '8d6', half: true }, fixed(12));
  assert.equal(r.results[0].passed, true, '12 + 2 = 14 saves');
  assert.equal(a.hp, 20);
  assert.equal(r.results[1].autoFail, true);
  assert.equal(b.hp, 10);
  const c = { id: 'c', name: 'Bandit', hp: 11 };
  resolveArea([c], { save: 'wis', dc: 15, condition: 'frightened', rounds: 10, name: 'Cause Fear' }, fixed(3));
  assert.deepEqual(c.conditions, ['frightened']);
  assert.equal(c.effects[0].rounds, 10);
});

test('concentration: DC 10 or half the damage, lost at 0 hp', () => {
  const t = { name: 'Mira', hp: 20, conditions: [] };
  startConcentration(t, 'Bless', 10);
  assert.ok(t.conditions.includes('concentrating'));
  let c = concentrationCheck(t, 30, fixed(14));
  assert.equal(c.dc, 15);
  assert.equal(c.kept, false);
  assert.equal(t.concentration, null);
  assert.ok(!t.conditions.includes('concentrating'));
  assert.equal(t.effects.length, 0);
  startConcentration(t, 'Bless', 10);
  c = concentrationCheck(t, 4, fixed(10));
  assert.equal(c.dc, 10);
  assert.equal(c.kept, true);
  t.hp = 0;
  assert.equal(concentrationCheck(t, 5, fixed(20)).down, true);
  assert.equal(concentrationCheck(t, 5), null, 'nothing to check once it is gone');
});

test('timed effects count down and take their condition with them', () => {
  const t = { conditions: ['restrained'] };
  addEffect(t, { name: 'Web', rounds: 2, condition: 'restrained' });
  assert.equal(tickEffects(t).length, 0);
  assert.equal(t.effects[0].rounds, 1);
  assert.equal(tickEffects(t)[0].name, 'Web');
  assert.deepEqual(t.conditions, []);
});

test('reading spells: durations and saves', () => {
  assert.deepEqual(spellDuration(spellByName('Bless').text), { concentration: true, rounds: 10 });
  assert.deepEqual(spellSave(spellByName('Fireball')), { save: 'dex', half: true, damage: '8d6' });
  assert.equal(spellSave(spellByName('Magic Missile')), null);
  assert.equal(saveMod({ initMod: 3 }, 'dex'), 3);
  assert.equal(saveMod({ sheet: { level: 1, abilities: { wis: 16 }, saves: ['wis'] } }, 'wis'), 5);
  assert.ok(tokenInCells({ x: 1, y: 1, size: 2 }, [2 * 10 + 2], { w: 10 }));
});
