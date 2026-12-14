import Decimal from 'break_infinity.js';
import { getBiome, biomeIndex } from './biomes';
import {
  ITEM_BASE, MARCUS_RARE_MULT, MYTHIC_BIOME, RARITY_BONUS, RARITY_ODDS, ROLL_MAX, SLOTS,
  type Rarity, type Slot,
} from './constants';

export interface Item {
  id: number;
  slot: Slot;
  rarity: Rarity;
  /** 0..ROLL_MAX */
  roll: number;
  foundDepth: number;
  name: string;
}

export type Rand = () => number;

const TYPE_NAMES: Record<Slot, string[]> = {
  drill: ['Drill', 'Auger', 'Bore'],
  visor: ['Visor', 'Lens', 'Optic'],
  plating: ['Plating', 'Shell', 'Cuirass'],
  treads: ['Treads', 'Boots', 'Grips'],
  lantern: ['Lantern', 'Lamp', 'Glowjar'],
  charm: ['Charm', 'Trinket', 'Token'],
};

const SUFFIXES = [
  'of Echoes', 'of the Deep', 'of Whiskers', 'of Embers', 'of Quiet Paws', 'of the Burrow',
  'of Little Lights', 'of Good Digging', 'of the Long Tunnel', 'of Soft Thunder', 'of Warm Fur',
  'of the Deep Choir', 'of First Light', 'of Lost Maps',
];

/** Item margin in depth units: what it adds on top of the depth it was found at. */
export function itemMargin(it: Item): number {
  return ITEM_BASE + RARITY_BONUS[it.rarity] + it.roll;
}

/** log-power in depth units: power = 10^(score/10). */
export function itemScore(it: Item): number {
  return it.foundDepth + itemMargin(it);
}

export function itemPower(it: Item): Decimal {
  return Decimal.pow(10, itemScore(it) / 10);
}

export function rollRarity(rand: Rand, depth: number): Rarity {
  const odds = RARITY_ODDS.slice();
  for (let r = 2; r < odds.length; r++) odds[r] *= MARCUS_RARE_MULT;
  if (biomeIndex(depth) < MYTHIC_BIOME) odds[5] = 0;
  odds[0] = Math.max(0, 1 - odds.slice(1).reduce((a, b) => a + b, 0));
  let x = rand();
  for (let r = 0; r < odds.length; r++) {
    if (x < odds[r]) return r as Rarity;
    x -= odds[r];
  }
  return 0;
}

export function makeItem(id: number, rand: Rand, depth: number, force: { slot?: Slot; rarity?: Rarity } = {}): Item {
  const slot = force.slot ?? SLOTS[Math.floor(rand() * SLOTS.length)];
  const rarity = force.rarity ?? rollRarity(rand, depth);
  const roll = Math.round(rand() * ROLL_MAX * 10) / 10;
  const biome = getBiome(biomeIndex(depth));
  const types = TYPE_NAMES[slot];
  let name = `${biome.material} ${types[Math.floor(rand() * types.length)]}`;
  if (rarity >= 2) name += ' ' + SUFFIXES[Math.floor(rand() * SUFFIXES.length)];
  return { id, slot, rarity, roll, foundDepth: depth, name };
}

export function starterItem(id: number, slot: Slot): Item {
  return { id, slot, rarity: 0, roll: 1, foundDepth: 0, name: `Rootwood ${TYPE_NAMES[slot][0]}` };
}
