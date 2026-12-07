import test from 'node:test';
import assert from 'node:assert/strict';
import { roll, parse } from '../public/js/shared/dice.js';

const seq = (...vals) => {
  let i = 0;
  return () => vals[i++ % vals.length];
};

test('adds dice and modifiers', () => {
  const r = roll('2d6+3', seq(4, 5));
  assert.equal(r.total, 12);
});

test('advantage keeps the highest', () => {
  const r = roll('2d20kh1+2', seq(7, 15));
  assert.equal(r.total, 17);
  assert.deepEqual(r.detail[0].rolls.map((x) => x.kept), [false, true]);
});

test('disadvantage keeps the lowest', () => {
  assert.equal(roll('2d20kl1', seq(7, 15)).total, 7);
});

test('drop lowest for stat rolls', () => {
  assert.equal(roll('4d6dl1', seq(1, 6, 4, 3)).total, 13);
});

test('subtraction and percentile', () => {
  assert.equal(roll('1d8-2', seq(5)).total, 3);
  assert.equal(parse('d%')[0].sides, 100);
});

test('natural 20 and natural 1 are flagged', () => {
  assert.equal(roll('1d20+5', seq(20)).crit, 'success');
  assert.equal(roll('1d20', seq(1)).crit, 'fail');
  assert.equal(roll('2d20kh1', seq(1, 20)).crit, 'success');
  assert.equal(roll('1d6', seq(6)).crit, null);
});

test('rejects nonsense and abuse', () => {
  assert.throws(() => roll('hello'));
  assert.throws(() => roll('1000d6'));
  assert.throws(() => roll('1d1'));
  assert.throws(() => roll('2d20kh3'));
  assert.throws(() => roll(''));
});

test('real rolls stay in range', () => {
  for (let i = 0; i < 500; i++) {
    const t = roll('1d20').total;
    assert.ok(t >= 1 && t <= 20);
  }
});
