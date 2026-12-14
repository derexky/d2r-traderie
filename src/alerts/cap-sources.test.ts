// Run after a build: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { affixCaps, itemCaps, runewordCaps } from './cap-sources.js';

// properties.json: the stats each property code writes
const STATS = {
  hp: ['maxhp'],
  'res-all': ['fireresist', 'lightresist', 'coldresist', 'poisonresist'],
  'res-fire': ['fireresist'],
  'res-cold': ['coldresist'],
  cast3: ['item_fastercastrate'],
  'dmg-cold': ['coldmindam', 'coldmaxdam'],
  // no stats in properties.json: keyed by the code itself
  'dmg%': [],
};

test('itemCaps: each stat sums the props writing it, so all resistances count toward each single one', () => {
  const row = { prop1: 'res-all', min1: 10, max1: 20, prop2: 'res-fire', min2: 5, max2: 30, prop3: 'dmg%', min3: 100, max3: 150 };
  assert.deepEqual(itemCaps([row], STATS), {
    fireresist: 50, lightresist: 20, coldresist: 20, poisonresist: 20, 'dmg%': 150,
  });
});

test('itemCaps: rows sharing a name (variants of one item) take the highest per stat', () => {
  const a = { prop1: 'hp', max1: 30 };
  const b = { prop1: 'hp', max1: 45, prop2: 'res-fire', max2: 10 };
  assert.deepEqual(itemCaps([a, b], STATS), { maxhp: 45, fireresist: 10 });
});

test('affixCaps: one affix per group, so a stat is its best roll summed over the groups', () => {
  const affixes = [
    { group: 'g1', mods: [{ code: 'hp', max: 20 }] },
    { group: 'g1', mods: [{ code: 'hp', max: 45 }] },
    { group: 'g2', mods: [{ code: 'hp', max: 10 }, { code: 'res-fire', max: 11 }] },
  ];
  assert.deepEqual(affixCaps(affixes, STATS), { maxhp: 55, fireresist: 11 });
});

test("runewordCaps: the runeword's own props plus each rune's best socket bonus", () => {
  const rw = { Rune1: 'r10', Rune2: 'r10', T1Code1: 'cast3', T1Min1: 25, T1Max1: 35, T1Code2: 'res-cold', T1Max2: 5 };
  const gems = {
    r10: {
      weaponMod1Code: 'dmg-cold', weaponMod1Min: 3, weaponMod1Max: 14,
      helmMod1Code: 'res-cold', helmMod1Max: 30,
      shieldMod1Code: 'res-cold', shieldMod1Max: 35,
    },
  };
  assert.deepEqual(runewordCaps(rw, gems, STATS), {
    item_fastercastrate: 35,
    coldresist: 5 + 35 + 35,
    coldmindam: 28,
    coldmaxdam: 28,
  });
});
