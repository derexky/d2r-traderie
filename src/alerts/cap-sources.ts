// Highest legit value per game stat, from d2data's game tables (see scripts/build-stat-caps.ts). Keyed by stat rather
// than property code so properties writing the same stat add up: all resistances counts toward each single one,
// cast1/cast2/cast3 are all Faster Cast Rate
export type Caps = Record<string, number>;
// properties.json: property code → the stats it writes; a code without stats (dmg%) keys itself
export type PropStats = Record<string, string[]>;
type Row = Record<string, unknown>;
type Mod = { code: string; max: number };

function sumCaps(caps: Caps[]): Caps {
  const out: Caps = {};
  for (const c of caps) for (const [k, v] of Object.entries(c)) out[k] = (out[k] ?? 0) + v;
  return out;
}

function bestCaps(caps: Caps[]): Caps {
  const out: Caps = {};
  for (const c of caps) for (const [k, v] of Object.entries(c)) out[k] = Math.max(out[k] ?? -Infinity, v);
  return out;
}

function modCaps(mods: Mod[], stats: PropStats): Caps {
  return sumCaps(mods.map((m) => {
    const keys = stats[m.code]?.length ? stats[m.code] : [m.code];
    return Object.fromEntries(keys.map((k) => [k, m.max]));
  }));
}

// The numbered mods of a game table row; `keys(i)` names mod i's code and max columns, e.g. prop1/max1
function rowMods(row: Row, keys: (i: number) => [string, string]): Mod[] {
  const out: Mod[] = [];
  // ponytail: game tables number mods up to 12 at most; numbering may skip, so no early stop
  for (let i = 1; i <= 12; i++) {
    const [code, max] = keys(i);
    if (typeof row[code] === 'string' && row[code]) out.push({ code: row[code] as string, max: Number(row[max] ?? 0) });
  }
  return out;
}

// Uniques and set items: rows sharing a name are variants of one item, so take the highest of each
export function itemCaps(rows: Row[], stats: PropStats): Caps {
  return bestCaps(rows.map((r) => modCaps(rowMods(r, (i) => [`prop${i}`, `max${i}`]), stats)));
}

// Magic and rare items hold at most one affix per group
export function affixCaps(affixes: { group: string; mods: Mod[] }[], stats: PropStats): Caps {
  const groups = new Map<string, Caps[]>();
  for (const a of affixes) groups.set(a.group, [...(groups.get(a.group) ?? []), modCaps(a.mods, stats)]);
  return sumCaps([...groups.values()].map(bestCaps));
}

// The runeword's own mods plus its runes' socket bonuses; the base is unknown, so each rune adds its best of
// weapon, helm and shield
export function runewordCaps(rw: Row, gems: Record<string, Row>, stats: PropStats): Caps {
  const runes = Object.keys(rw).filter((k) => /^Rune\d$/.test(k)).map((k) => gems[rw[k] as string] ?? {});
  return sumCaps([
    modCaps(rowMods(rw, (i) => [`T1Code${i}`, `T1Max${i}`]), stats),
    ...runes.map((g) => bestCaps(['weapon', 'helm', 'shield'].map((slot) =>
      modCaps(rowMods(g, (i) => [`${slot}Mod${i}Code`, `${slot}Mod${i}Max`]), stats)))),
  ]);
}
