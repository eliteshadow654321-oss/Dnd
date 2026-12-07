import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localRecap, publicLog, writeRecap } from '../server/recap.js';

const room = {
  chat: [
    { ts: 1000, from: 'p1', name: 'Mira', label: 'Initiative', roll: { total: 15, expression: '1d20+2' } },
    { ts: 1100, from: 'p1', name: 'Mira', label: 'Longsword vs Goblin', roll: { total: 22, crit: 'success' }, hit: true },
    { ts: 1200, from: 'narrator', name: 'Narrator', text: 'The Goblin falls.' },
    { ts: 1300, from: 'p2', name: 'Ilsa', text: 'Ilsa casts Fireball with a 3rd-level slot. Boom.' },
    { ts: 1400, from: 'gm', name: 'GM', text: 'secret plan', gmOnly: true },
    { ts: 1500, from: 'p2', name: 'Ilsa', text: 'psst', to: 'p1' },
    { ts: 1600, from: 'p2', name: 'Ilsa', text: 'Let’s go back to town.' },
  ],
};

test('recaps leave out GM-only messages and whispers', () => {
  assert.equal(publicLog(room).length, 5);
  const r = localRecap(room, 0, 1000 + 45 * 60000);
  assert.match(r, /45 minutes/);
  assert.match(r, /Goblin falls/);
  assert.match(r, /Natural 20s: Mira/);
  assert.match(r, /Fireball/);
  assert.match(r, /1 fight broke out/);
  assert.ok(!/secret plan|psst/.test(r));
  assert.equal(localRecap(room, 99999), null);
});

test('with AI off, the recap is the plain summary', async () => {
  const r = await writeRecap(room, { ai: false });
  assert.equal(r.source, 'summary');
});
