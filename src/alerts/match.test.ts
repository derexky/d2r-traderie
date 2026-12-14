// Run after a build: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Alert, RawListing, alertQuery, byRecipient, channelOf, concatenatedRolls, listingValue, matchAlert, propCatalog, splitRolls, statCap, summarizeProps } from './match.js';

const listing = (prices: RawListing['prices'], props: [string, unknown][] = []): RawListing => ({
  id: 1,
  item_id: 7,
  prices,
  properties: [
    { name: 'Mode', string: 'softcore' },
    { name: 'Ladder', bool: true },
    ...props.map(([name, v]) => ({ name, ...(typeof v === 'number' ? { number: v } : typeof v === 'boolean' ? { bool: v } : { string: v as string }) })),
  ],
});

const values = new Map([['Vex Rune', 0.5], ['Ist Rune', 0.16], ['Mal Rune', 0.1], ['Ber Rune', 3.5]]);

const FCR = '+{{value}}% Faster Cast Rate';
const BASE = 'Base Item (Shield, Sword) 4';
const alert: Alert = {
  id: 1, item: 'Spirit', item_id: 7, ladder: true, mode: 'sc', max_value: 1,
  conditions: [
    { id: 520, name: FCR, type: 'number', min: 35 },
    { id: 1197, name: BASE, type: 'string', values: ['Monarch', 'Phase Blade'] },
    { id: 738, name: 'Ethereal', type: 'bool', value: false },
  ],
  recipients: [],
};

test('channelOf tells LINE, Telegram and Discord apart and rejects the rest', () => {
  assert.equal(channelOf(`U${'a'.repeat(32)}`), 'line');
  assert.equal(channelOf('tg:-1001234567890'), 'telegram');
  assert.equal(channelOf('tg:@d2r_alerts'), 'telegram');
  assert.equal(channelOf('https://discord.com/api/webhooks/123/abc-DEF_9'), 'discord');
  for (const bad of ['U123', 'tg:', 'https://evil.com/api/webhooks/1/x', 'https://discord.com/api/webhooks/1/x?wait=1']) {
    assert.equal(channelOf(bad), undefined, bad);
  }
});

test('byRecipient: one message per recipient with all their hits', () => {
  const got = byRecipient([{ to: ['U1', 'U2'], text: 'a' }, { to: ['U2'], text: 'b' }]);
  assert.deepEqual([...got], [['U1', ['a']], ['U2', ['a', 'b']]]);
});

test('alertQuery: numbers by id, strings and bools by name', () => {
  assert.equal(
    decodeURIComponent(alertQuery({ ...alert, conditions: [...alert.conditions, { id: 400, name: 'Mana', type: 'number', min: 100, max: 112 }] })),
    'prop_Platform=PC&prop_Mode=softcore&prop_Ladder=true&prop_520Min=35&prop_Base Item (Shield, Sword) 4=Monarch,Phase Blade'
      + '&prop_Ethereal=false&prop_400Min=100&prop_400Max=112',
  );
  // spaces must be %20, not +
  assert.ok(alertQuery(alert).includes('prop_Base%20Item'));
});

test('listingValue takes the cheapest group and multiplies quantity', () => {
  assert.equal(listingValue(listing([
    { name: 'Vex Rune', quantity: 3, group: 0 },
    { name: 'Ist Rune', quantity: 1, group: 1 },
    { name: 'Mal Rune', quantity: 1, group: 1 },
  ]), values), 0.26);
});

test('listingValue skips groups with an item missing from the value table', () => {
  assert.equal(listingValue(listing([{ name: 'Jewel', group: 0 }, { name: 'Ber Rune', group: 1 }]), values), 3.5);
  assert.equal(listingValue(listing([{ name: 'Jewel' }, { name: 'Ber Rune' }]), values), null, 'same group');
});

test('matchAlert', () => {
  const ok: [string, unknown][] = [[FCR, 35], [BASE, 'Monarch'], ['Ethereal', false]];
  const vex = [{ name: 'Vex Rune' }];
  assert.equal(matchAlert(alert, listing(vex, ok), values), 0.5);
  assert.equal(matchAlert(alert, listing([{ name: 'Vex Rune', quantity: 3 }], ok), values), null, 'too expensive');
  assert.equal(matchAlert(alert, listing(vex, [[FCR, 30], [BASE, 'Monarch'], ['Ethereal', false]]), values), null, 'below min');
  assert.equal(matchAlert(alert, listing(vex, [[FCR, 2530], [BASE, 'Monarch'], ['Ethereal', false]]), values), null, 'rolls 25/30 in one field');
  assert.equal(matchAlert(alert, listing(vex, [[FCR, 3535], [BASE, 'Monarch'], ['Ethereal', false]]), values), 0.5, 'rolls 35/35 in one field');
  assert.equal(matchAlert(alert, listing(vex, [[BASE, 'Monarch'], ['Ethereal', false]]), values), null, 'number missing');
  assert.equal(matchAlert(alert, listing(vex, [[FCR, 35], [BASE, 'Aegis'], ['Ethereal', false]]), values), null, 'other base');
  assert.equal(matchAlert(alert, listing(vex, [[FCR, 35], [BASE, 'Monarch'], ['Ethereal', true]]), values), null, 'ethereal');
  assert.equal(matchAlert({ ...alert, ladder: false }, listing(vex, ok), values), null, 'wrong ladder');
  assert.equal(matchAlert({ ...alert, item_id: 8 }, listing(vex, ok), values), null, 'other item');
  assert.equal(matchAlert(alert, { ...listing(vex, ok), item_id: '7' }, values), 0.5, 'item id as string');
  const capped: Alert = { ...alert, conditions: [{ id: 520, name: FCR, type: 'number', max: 30 }] };
  assert.equal(matchAlert(capped, listing(vex, [[FCR, 25]]), values), 0.5, 'max only');
  assert.equal(matchAlert(capped, listing(vex, [[FCR, 35]]), values), null, 'above max');
  const bundle = { ...listing([{ name: 'Ber Rune', quantity: 3 }], ok), amount: 2 };
  assert.equal(matchAlert({ ...alert, max_value: 6 }, bundle, values), 5.25, 'priced per item');
  assert.equal(matchAlert({ ...alert, max_value: 6 }, { ...bundle, stock: true }, values), null, 'stock: price is already each');
  assert.equal(matchAlert({ ...alert, max_value: 11 }, { ...bundle, stock: true }, values), 10.5, 'stock priced each');
});

test('summarizeProps', () => {
  const stats = summarizeProps([
    { [FCR]: 35, Ethereal: true, Ladder: true, [BASE]: 'Monarch' },
    { [FCR]: 25, [BASE]: 'Monarch' },
    { [FCR]: 30, [BASE]: 'Phase Blade', Mode: 'softcore' },
    { 'Game version': 'x', Ethereal: null },
  ]);
  assert.deepEqual(stats, [
    { name: FCR, type: 'number', rate: 0.75, min: 25, median: 30, max: 35 },
    { name: BASE, type: 'string', rate: 0.75, values: ['Monarch', 'Phase Blade'] },
    { name: 'Ethereal', type: 'bool', rate: 0.25, values: ['true'] },
  ]);
});

test('propCatalog: schema with stats, used ones first, combo props dropped', () => {
  const catalog = propCatalog(
    [
      { id: 400, name: 'Mana', type: 'number', options: null },
      { id: 520, name: FCR, type: 'number' },
      { id: 1197, name: BASE, type: 'string', options: ['Monarch', 'Aegis'] },
      { id: 800, name: 'Ladder', type: 'bool' },
      { id: 999, name: 'Some Date', type: 'date' },
    ],
    [{ name: FCR, type: 'number', rate: 0.9, min: 25, median: 35, max: 35 }],
  );
  assert.deepEqual(catalog, [
    { id: 520, name: FCR, type: 'number', stat: { rate: 0.9, min: 25, median: 35, max: 35 } },
    { id: 1197, name: BASE, type: 'string', options: ['Monarch', 'Aegis'] },
    { id: 400, name: 'Mana', type: 'number' },
  ]);
});

test('concatenatedRolls: several rolls typed into one field', () => {
  assert.deepEqual(concatenatedRolls(232425, 35), [23, 24, 25]);
  for (const [n, min] of [[3540, 35], [2535, 35], [555, 5]]) assert.ok(concatenatedRolls(n, min), String(n));
  // real rolls: under 10x min, zero chunks, spread too wide, descending
  for (const [n, min] of [[45, 35], [350, 35], [1500, 100], [1020, 100], [4035, 35], [2324, 300]]) {
    assert.equal(concatenatedRolls(n, min), undefined, String(n));
  }
});

test('splitRolls: fewest rolls within the cap', () => {
  assert.deepEqual(splitRolls(40, 45), [40]);
  assert.deepEqual(splitRolls(363840, 45), [36, 38, 40]);
  assert.deepEqual(splitRolls(4045, 45), [40, 45]);
  assert.deepEqual(splitRolls(111, 1), [1, 1, 1]);
  assert.equal(splitRolls(4600, 45), undefined, 'a zero roll is impossible');
});

test('statCap: legit ceiling from affixes; a listing of several copies matches when any of them does', () => {
  const LIFE = '+{{value}} to Life';
  assert.equal(statCap('Grand Charm', LIFE), 45);
  assert.equal(statCap('Grand Charm', '+{{value}} to Combat Skills (Paladin Only)'), 1);
  assert.equal(statCap('Spirit', FCR), undefined, 'not an affix-only item');
  assert.equal(statCap('Grand Charm', 'Required Level {{value}}'), undefined, 'unmapped');

  const gc: Alert = { ...alert, item: 'Grand Charm', conditions: [{ id: 418, name: LIFE, type: 'number', min: 35 }] };
  const vex = [{ name: 'Vex Rune', quantity: 1 }];
  assert.equal(matchAlert(gc, listing(vex, [[LIFE, 45]]), values), 0.5);
  assert.equal(matchAlert(gc, listing(vex, [[LIFE, 232425]]), values), null, '23/24/25: none reaches 35');
  assert.equal(matchAlert(gc, listing(vex, [[LIFE, 233640]]), values), 0.5, '23/36/40: two reach 35');
  assert.ok(decodeURIComponent(alertQuery(gc)).endsWith('prop_418Min=35'), 'no cap sent, or Traderie drops multi-copy listings');
});
