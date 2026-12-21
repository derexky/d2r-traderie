import { STAT_CAPS } from './stat-caps';

export type PropType = 'number' | 'string' | 'bool';
export type PropValue = number | boolean | string;

// One property filter, sent to Traderie as a query param and re-checked on every returned listing.
// `id` and `name` come from the item's property schema (GET alerts/props)
export type Condition =
  | { id: number; name: string; type: 'number'; min?: number; max?: number }
  | { id: number; name: string; type: 'string'; values: string[] }
  | { id: number; name: string; type: 'bool'; value: boolean };

export interface Alert {
  id: number;
  item: string;
  // Traderie's item id; listings are fetched by it, so other items can't crowd the page out
  item_id: number;
  ladder: boolean;
  mode: 'sc' | 'hc';
  // Same unit as this combo's price_values
  max_value: number;
  conditions: Condition[];
  // See RECIPIENT; empty means the default LINE_ALERT_TO
  recipients: string[];
}

// The channel is told by the recipient's form, so one alert can mix them
export const RECIPIENT = {
  // user / group / room id
  line: /^[UCR][0-9a-f]{32}$/,
  // tg:<chat id> or tg:@channel
  telegram: /^tg:(-?\d+|@\w{5,})$/,
  discord: /^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/,
};

export const channelOf = (to: string) =>
  (Object.keys(RECIPIENT) as (keyof typeof RECIPIENT)[]).find((k) => RECIPIENT[k].test(to));

// For logs: a Discord webhook URL is its own secret
export const recipientLabel = (to: string) =>
  channelOf(to) === 'discord' ? `discord webhook ${to.split('/')[5]}` : to;

// One message per recipient, holding every hit of the alerts they receive
export const RETRY_MS = 10 * 60_000;

// Remembers when a hit first failed to push; true once it has kept failing for RETRY_MS, so the caller stops retrying it
export function retryExpired(firstFailed: Map<string, number>, key: string, now: number): boolean {
  const first = firstFailed.get(key) ?? now;
  if (now - first < RETRY_MS) {
    firstFailed.set(key, first);
    return false;
  }
  firstFailed.delete(key);
  return true;
}

export function byRecipient(hits: { to: string[]; text: string }[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const h of hits) for (const to of h.to) out.set(to, [...(out.get(to) ?? []), h.text]);
  return out;
}

export interface RawListing {
  id?: string | number;
  // A string in listings fetched by item id
  item_id?: string | number;
  item?: { name?: string };
  // How many of the item the listing sells: for its whole price, or each at its price when `stock` is set
  amount?: number;
  stock?: boolean;
  prices?: { name?: string; quantity?: number; group?: number }[];
  properties?: { name?: string; property?: string; string?: string | null; number?: number | null; bool?: boolean | null }[];
}

// Traderie property → the game stat (properties.txt) it shows, as STAT_CAPS keys them. A list is a stat set that
// moves together (all resistances): it caps at the lowest of them. Skills are matched by name below
export const PROP_STATS: Record<string, string | string[]> = {
  '+{{value}} to Life': 'maxhp',
  '+{{value}} to Mana': 'maxmana',
  '+{{value}} Maximum Stamina': 'maxstamina',
  '+{{value}} Life after each Kill': 'item_healafterkill',
  '+{{value}} to Mana after each Kill': 'item_manaafterkill',
  'Increase Maximum Life {{value}}%': 'item_maxhp_percent',
  'Increase Maximum Mana {{value}}%': 'item_maxmana_percent',
  'Replenish Life +{{value}}': 'hpregen',
  'Regenerate Mana {{value}}%': 'manarecoverybonus',
  '{{value}}% Life stolen per hit': 'lifedrainmindam',
  '{{value}}% Mana stolen per hit': 'manadrainmindam',
  '+{{value}} to Strength': 'strength',
  '+{{value}} to Dexterity': 'dexterity',
  '+{{value}} to Vitality': 'vitality',
  '+{{value}} to Energy': 'energy',
  '+{{value}} to all Attributes': ['strength', 'dexterity', 'vitality', 'energy'],
  '+{{value}} to All Skills': 'item_allskills',
  '+{{value}}% Enhanced Defense': 'item_armor_percent',
  '+{{value}} to Attack Rating': 'tohit',
  '{{value}}% Bonus to Attack Rating': 'item_tohit_percent',
  '+{{value}}% Enhanced Damage': 'dmg%',
  '+{{value}} to Minimum Damage': 'dmg-min',
  '+{{value}} to Maximum Damage': 'dmg-max',
  '+{{value}}% Damage to Undead': 'item_undeaddamage_percent',
  '+{{value}}% Damage to Demons': 'item_demondamage_percent',
  '+{{value}} to Minimum Fire Damage': 'firemindam',
  '+{{value}} to Maximum Fire Damage': 'firemaxdam',
  '+{{value}} to Minimum Cold Damage': 'coldmindam',
  '+{{value}} to Maximum Cold Damage': 'coldmaxdam',
  '+{{value}} to Minimum Lightning Damage': 'lightmindam',
  '+{{value}} to Maximum Lightning Damage': 'lightmaxdam',
  '+{{value}} to All Resistances': ['fireresist', 'coldresist', 'lightresist', 'poisonresist'],
  'Fire Resist +{{value}}%': 'fireresist',
  'Cold Resist +{{value}}%': 'coldresist',
  'Lightning Resist +{{value}}%': 'lightresist',
  'Poison Resist +{{value}}%': 'poisonresist',
  'Magic Resist +{{value}}%': 'magicresist',
  'Physical Damage Received Reduced by {{value}}%': 'damageresist',
  'Damage Reduced by {{value}}': 'normal_damage_reduction',
  'Magic Damage Reduced by {{value}}': 'magic_damage_reduction',
  '+{{value}}% Damage Taken Goes To Mana': 'item_damagetomana',
  'Attacker Takes Damage of {{value}}': 'item_attackertakesdamage',
  '+{{value}}% to Fire Skill Damage': 'passive_fire_mastery',
  '+{{value}}% to Cold Skill Damage': 'passive_cold_mastery',
  '+{{value}}% to Lightning Skill Damage': 'passive_ltng_mastery',
  '+{{value}}% to Poison Skill Damage': 'passive_pois_mastery',
  '+{{value}}% to Magic Skill Damage': 'passive_mag_mastery',
  '-{{value}}% to Enemy Fire Resistance': 'passive_fire_pierce',
  '-{{value}}% to Enemy Cold Resistance': 'passive_cold_pierce',
  '-{{value}}% to Enemy Lightning Resistance': 'passive_ltng_pierce',
  '-{{value}}% to Enemy Poison Resistance': 'passive_pois_pierce',
  '-{{value}}% to Enemy Magic Resistance': 'passive_mag_pierce',
  '{{value}}% Extra Gold from Monsters': 'item_goldbonus',
  '{{value}}% Better Chance of Getting Magic Items': 'item_magicbonus',
  '+{{value}}% to Experience Gained': 'item_addexperience',
  'Reduces all Vendor Prices {{value}}%': 'item_reducedprices',
  '+{{value}} to Light Radius': 'item_lightradius',
  '+{{value}}% Faster Hit Recovery': 'item_fastergethitrate',
  '+{{value}}% Faster Run/Walk': 'item_fastermovevelocity',
  '+{{value}}% Increased Attack Speed': 'item_fasterattackrate',
  '+{{value}}% Faster Cast Rate': 'item_fastercastrate',
};

// Highest value the property can legitimately roll on the item; undefined when unknown (no game data for the item,
// unmapped property, or a stat the item doesn't roll)
export function statCap(item: string | undefined, prop: string): number | undefined {
  const caps = item === undefined ? undefined : STAT_CAPS[item];
  if (!caps) return undefined;
  if (/^\+\{\{value\}\} to \w+ Skill Levels$/.test(prop)) return caps.item_addclassskills;
  // "+3 to Lightning Bolt (Amazon Only)" and "+4 to Lightning Skills (Amazon Only)" read alike: a single skill or a
  // skill tab, so cap at both together
  if (/^\+\{\{value\}\} to .+ \(\w+ Only\)$/.test(prop)) {
    const both = ['item_addskill_tab', 'item_singleskill'].filter((s) => s in caps);
    return both.length ? both.reduce((sum, s) => sum + caps[s], 0) : undefined;
  }
  const stats = [PROP_STATS[prop] ?? []].flat();
  return stats.length && stats.every((s) => s in caps) ? Math.min(...stats.map((s) => caps[s])) : undefined;
}

// Traderie filters numbers by property id (prop_<id>Min / prop_<id>Max) but strings and bools by name
// (prop_<name>=a,b), the same params its own search sidebar sends. No max beyond the alert's own: a seller listing
// several copies types every roll into one field (36/38/40 Life becomes 363840), and matchAlert splits those
export function alertQuery(a: Pick<Alert, 'ladder' | 'mode' | 'conditions'>): string {
  const q = new URLSearchParams({
    prop_Platform: 'PC',
    prop_Mode: a.mode === 'hc' ? 'hardcore' : 'softcore',
    prop_Ladder: String(a.ladder),
  });
  for (const c of a.conditions) {
    if (c.type === 'number') {
      if (c.min !== undefined) q.set(`prop_${c.id}Min`, String(c.min));
      if (c.max !== undefined) q.set(`prop_${c.id}Max`, String(c.max));
    } else {
      q.set(`prop_${c.name}`, c.type === 'string' ? c.values.join(',') : String(c.value));
    }
  }
  return q.toString().replace(/\+/g, '%20');
}

// Alerts with the same item and query get the same listings page, so each group needs one fetch
export function groupByQuery<A extends Pick<Alert, 'item_id' | 'ladder' | 'mode' | 'conditions'>>(alerts: A[]): A[][] {
  const groups = new Map<string, A[]>();
  for (const a of alerts) {
    const key = `${a.item_id}|${alertQuery(a)}`;
    groups.set(key, [...groups.get(key) ?? [], a]);
  }
  return [...groups.values()];
}

// Cheapest price group's total value (different groups are alternatives the buyer picks from);
// null when no group can be valued, i.e. every group asks for something missing from `values`
export function listingValue(l: RawListing, values: Map<string, number>): number | null {
  const groups = new Map<number, number | null>();
  for (const p of l.prices ?? []) {
    const g = p.group ?? 0;
    const sum = groups.has(g) ? groups.get(g)! : 0;
    const v = values.get(p.name ?? '');
    groups.set(g, sum === null || v === undefined ? null : sum + v * (p.quantity ?? 1));
  }
  const valued = [...groups.values()].filter((v): v is number => v !== null);
  return valued.length ? Math.min(...valued) : null;
}

export function listingProps(l: RawListing): Record<string, PropValue | null> {
  const out: Record<string, PropValue | null> = {};
  for (const p of l.properties ?? []) out[p.name ?? p.property ?? ''] = p.string ?? p.number ?? p.bool ?? null;
  return out;
}

// The rolls a value longer than the stat's cap was typed from (36/38/40 Life → 363840): the fewest parts, each 1..cap
// with no leading zero, that spell it out; undefined when no split does. A value no longer than the cap is one roll even
// above it: the game tables miss superior bases, base mods and sockets (Fortitude 212% ED, Spirit 80 Cold Resist)
export function splitRolls(n: number, cap: number): number[] | undefined {
  if (String(n).length <= String(cap).length) return [n];
  const s = String(n);
  if (!Number.isInteger(n)) return undefined;
  // best[i]: fewest rolls spelling s[0, i)
  const best: (number[] | undefined)[] = [[]];
  for (let i = 1; i <= s.length; i++) {
    for (let j = Math.max(0, i - String(cap).length); j < i; j++) {
      const v = Number(s.slice(j, i));
      if (!best[j] || s[j] === '0' || v > cap || (best[i] && best[i]!.length <= best[j]!.length + 1)) continue;
      best[i] = [...best[j]!, v];
    }
  }
  return best[s.length];
}

// Fallback for properties without a statCap: a value that splits into equal-length, ascending, close-together rolls
// and dwarfs the alert's min reads as several rolls typed together; undefined otherwise.
// ponytail: heuristic; a legit roll that happens to read this way (e.g. Defense 2324 with min 200) is taken as rolls
export function concatenatedRolls(n: number, min: number): number[] | undefined {
  const s = String(n);
  if (!Number.isInteger(n) || n < min * 10) return undefined;
  for (let len = 1; len <= s.length / 2; len++) {
    if (s.length % len) continue;
    const parts = s.match(new RegExp(`.{${len}}`, 'g'))!;
    if (parts.some((p) => p.length > 1 && p[0] === '0')) continue;
    const nums = parts.map(Number);
    if (nums.every((v, i) => i === 0 || v >= nums[i - 1]) && nums[nums.length - 1] - nums[0] <= nums[0] / 2) return nums;
  }
  return undefined;
}

// A listing of several copies matches when any one of them does
function meets(c: Condition, have: PropValue | null | undefined, item: string): boolean {
  if (c.type === 'number') {
    if (typeof have !== 'number') return false;
    const cap = statCap(item, c.name);
    const rolls = cap !== undefined ? splitRolls(have, cap) : (c.min !== undefined && concatenatedRolls(have, c.min)) || [have];
    return !!rolls?.some((r) => (c.min === undefined || r >= c.min) && (c.max === undefined || r <= c.max));
  }
  return c.type === 'string' ? c.values.includes(have as string) : have === c.value;
}

// The listing's value per item when it satisfies the alert, else null. Traderie already filtered by the same
// conditions; checking again guards against it silently ignoring a param
export function matchAlert(a: Alert, l: RawListing, values: Map<string, number>): number | null {
  if (l.item_id !== undefined && String(l.item_id) !== String(a.item_id)) return null;
  const props = listingProps(l);
  // Traderie's prop_Ladder=false filter also returns listings without a Ladder prop
  if (props.Ladder !== a.ladder || props.Mode !== (a.mode === 'hc' ? 'hardcore' : 'softcore')) return null;
  if (!a.conditions.every((c) => meets(c, props[c.name], a.item))) return null;
  const total = listingValue(l, values);
  const value = total === null ? null : l.stock ? total : total / (l.amount || 1);
  return value !== null && value <= a.max_value ? value : null;
}

export interface PropStat {
  name: string;
  type: PropType;
  // Share of listings that have it, 0..1
  rate: number;
  min?: number;
  median?: number;
  max?: number;
  // Most common first
  values?: string[];
}

// Set by the alert itself or meaningless as a condition
export const NOT_CONDITIONS = new Set(['Mode', 'Ladder', 'Platform', 'Game version']);

// Which properties sellers fill in for an item, most common first
export function summarizeProps(listings: Record<string, PropValue | null>[]): PropStat[] {
  const stats = new Map<string, { type: PropType; nums: number[]; vals: Map<string, number>; n: number }>();
  for (const props of listings) {
    for (const [name, v] of Object.entries(props)) {
      if (v === null || NOT_CONDITIONS.has(name)) continue;
      const type: PropType = typeof v === 'boolean' ? 'bool' : typeof v === 'number' ? 'number' : 'string';
      const s = stats.get(name) ?? { type, nums: [] as number[], vals: new Map<string, number>(), n: 0 };
      s.n++;
      if (typeof v === 'number') s.nums.push(v);
      else s.vals.set(String(v), (s.vals.get(String(v)) ?? 0) + 1);
      stats.set(name, s);
    }
  }
  return [...stats.entries()].sort((a, b) => b[1].n - a[1].n).map(([name, s]) => {
    const stat: PropStat = { name, type: s.type, rate: s.n / listings.length };
    if (s.nums.length) {
      const a = s.nums.sort((x, y) => x - y);
      Object.assign(stat, { min: a[0], median: a[Math.floor(a.length / 2)], max: a[a.length - 1] });
    }
    if (s.vals.size) stat.values = [...s.vals.entries()].sort((x, y) => y[1] - x[1]).slice(0, 10).map(([v]) => v);
    return stat;
  });
}

export interface SchemaProp { id: number; name: string; type: string; options?: string[] | null }

export interface PropDef {
  id: number;
  name: string;
  type: PropType;
  // Every value Traderie accepts, for string properties
  options?: string[];
  // How sellers actually fill it in; absent when no sampled listing has it
  stat?: Omit<PropStat, 'name' | 'type'>;
}

// The item's filterable properties from Traderie's schema, annotated with seller stats; the ones sellers
// use come first (most common first), the rest by name
export function propCatalog(schema: SchemaProp[], stats: PropStat[]): PropDef[] {
  const byName = new Map(stats.map(({ name, type, ...s }) => [name, s]));
  return schema
    .filter((p) => !NOT_CONDITIONS.has(p.name) && ['number', 'string', 'bool'].includes(p.type))
    .map((p) => ({
      id: p.id,
      name: p.name,
      type: p.type as PropType,
      ...(p.type === 'string' && p.options ? { options: p.options } : {}),
      ...(byName.has(p.name) ? { stat: byName.get(p.name) } : {}),
    }))
    .sort((a, b) => (b.stat?.rate ?? 0) - (a.stat?.rate ?? 0) || a.name.localeCompare(b.name));
}
