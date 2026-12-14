import Decimal from 'break_infinity.js';
import { biomeIndex } from './biomes';
import {
  BASE_MARGIN, CAMP_U, DROPS_PER_DEPTH, K, MAX_U, OCTAVE_DROP_MULT, PACK_NOTABLE_CAP, SLOTS,
  STEP_H, UPGRADE_MIN, type Slot,
} from './constants';
import { itemPower, itemScore, makeItem, starterItem, type Item, type Rand } from './items';

export interface Pack {
  /** Best find per slot since the pack was last opened. */
  best: Partial<Record<Slot, Item>>;
  /** Epic+ finds that weren't the best in their slot. */
  notable: Item[];
  finds: number;
  salvaged: number;
  scrap: string;
  sinceMs: number;
  depthFrom: number;
  trainedH: number;
  biomes: number[];
  /** In-game hours since the pack was last opened (digging + camp). */
  hours: number;
  /** Item ids already offered as a toast, so they aren't offered twice. */
  offered: number[];
}

export interface GameState {
  v: 1;
  lastTickMs: number;
  depth: number;
  equipped: Record<Slot, Item>;
  pack: Pack;
  camped: boolean;
  trainedH: number;
  scrap: string;
  nextId: number;
  totalFinds: number;
  biome: number;
  dropAccum: number;
  settings: { keepAwake: boolean };
}

export interface Upgrade {
  item: Item;
  old: Item;
  /** Fractional power gain, e.g. 0.38 for +38%. */
  gain: number;
}

export interface Haul {
  hours: number;
  depthFrom: number;
  depthTo: number;
  finds: number;
  upgrades: Upgrade[];
  notable: Item[];
  salvaged: number;
  scrap: Decimal;
  trainedH: number;
  biomes: number[];
}

export interface TickEvents {
  finds: Item[];
  biomesEntered: number[];
  campedNow: boolean;
}

function emptyPack(nowMs: number, depth: number): Pack {
  return { best: {}, notable: [], finds: 0, salvaged: 0, scrap: '0', sinceMs: nowMs, depthFrom: depth, trainedH: 0, biomes: [], hours: 0, offered: [] };
}

export function newGame(nowMs: number): GameState {
  const equipped = {} as Record<Slot, Item>;
  SLOTS.forEach((s, i) => (equipped[s] = starterItem(i + 1, s)));
  return {
    v: 1, lastTickMs: nowMs, depth: 0, equipped, pack: emptyPack(nowMs, 0), camped: false,
    trainedH: 0, scrap: '0', nextId: SLOTS.length + 1, totalFinds: 0, biome: 0, dropAccum: 0,
    settings: { keepAwake: true },
  };
}

// ---- margin model -------------------------------------------------------

export function trainingBonus(trainedH: number): number {
  return 5 * Math.log10(1 + trainedH / 24);
}

export function bonusMargin(s: GameState): number {
  return trainingBonus(s.trainedH);
}

export function fullMargin(s: GameState): number {
  return BASE_MARGIN + bonusMargin(s);
}

export function meanScore(s: GameState): number {
  return SLOTS.reduce((a, k) => a + itemScore(s.equipped[k]), 0) / SLOTS.length;
}

export function currentMargin(s: GameState): number {
  return meanScore(s) + bonusMargin(s) - s.depth;
}

export function marginU(s: GameState): number {
  return Math.min(MAX_U, Math.max(0, currentMargin(s) / fullMargin(s)));
}

/** Depth per hour. */
export function digSpeed(s: GameState): number {
  if (s.camped) return 0;
  const u = marginU(s);
  return K * fullMargin(s) * u * u;
}

/** Hours until the party reaches the wall on current gear (closed form of du/dt = -K u^2). */
export function hoursToCamp(s: GameState): number {
  const u = marginU(s);
  if (s.camped || u <= CAMP_U) return 0;
  return (1 / CAMP_U - 1 / u) / K;
}

export function partyPower(s: GameState): Decimal {
  return Decimal.pow(10, (meanScore(s) + bonusMargin(s)) / 10);
}

export function powerGain(item: Item, old: Item): number {
  return Math.pow(10, (itemScore(item) - itemScore(old)) / 10) - 1;
}

// ---- simulation ---------------------------------------------------------

/** Advance the world by `hours`. Works the same for a frame (app open) or a week (offline catch-up). */
export function advance(s: GameState, hours: number, rand: Rand): TickEvents {
  const ev: TickEvents = { finds: [], biomesEntered: [], campedNow: false };
  s.pack.hours += hours;
  let left = hours;
  while (left > 1e-12) {
    if (s.camped) {
      s.trainedH += left;
      s.pack.trainedH += left;
      break;
    }
    if (marginU(s) <= CAMP_U) {
      s.camped = true;
      ev.campedNow = true;
      continue;
    }
    const dt = Math.min(STEP_H, left);
    const d0 = s.depth;
    const dd = digSpeed(s) * dt;
    s.depth += dd;
    left -= dt;

    s.dropAccum += dd * DROPS_PER_DEPTH * OCTAVE_DROP_MULT;
    while (s.dropAccum >= 1) {
      s.dropAccum -= 1;
      const at = d0 + dd * rand();
      const it = makeItem(s.nextId++, rand, at);
      addToPack(s, it);
      ev.finds.push(it);
    }
    const k = biomeIndex(s.depth);
    while (s.biome < k) {
      s.biome++;
      ev.biomesEntered.push(s.biome);
      s.pack.biomes.push(s.biome);
    }
  }
  // Keep per-frame event lists small during huge catch-ups; the pack holds the real record.
  if (ev.finds.length > 200) ev.finds = ev.finds.filter((f) => f.rarity >= 2).slice(-50);
  return ev;
}

function salvageValue(it: Item): Decimal {
  return itemPower(it).times(0.01 * (1 + it.rarity));
}

function salvageIntoPack(s: GameState, it: Item): void {
  s.pack.salvaged++;
  s.pack.scrap = new Decimal(s.pack.scrap).plus(salvageValue(it)).toString();
}

function setAside(s: GameState, it: Item): void {
  if (it.rarity >= 3) {
    s.pack.notable.push(it);
    if (s.pack.notable.length > PACK_NOTABLE_CAP) {
      s.pack.notable.sort((a, b) => b.rarity - a.rarity || itemScore(b) - itemScore(a));
      salvageIntoPack(s, s.pack.notable.pop()!);
    }
  } else {
    salvageIntoPack(s, it);
  }
}

export function addToPack(s: GameState, it: Item): void {
  s.totalFinds++;
  s.pack.finds++;
  const cur = s.pack.best[it.slot];
  if (!cur || itemScore(it) > itemScore(cur)) {
    if (cur) setAside(s, cur);
    s.pack.best[it.slot] = it;
  } else {
    setAside(s, it);
  }
}

export function pendingUpgrades(s: GameState): Upgrade[] {
  const ups: Upgrade[] = [];
  for (const slot of SLOTS) {
    const it = s.pack.best[slot];
    const old = s.equipped[slot];
    if (it && itemScore(it) - itemScore(old) > UPGRADE_MIN) ups.push({ item: it, old, gain: powerGain(it, old) });
  }
  return ups.sort((a, b) => b.gain - a.gain);
}

/** Equip one item straight from the pack (a tapped toast). */
export function equipFromPack(s: GameState, it: Item): void {
  const old = s.equipped[it.slot];
  s.equipped[it.slot] = it;
  if (s.pack.best[it.slot]?.id === it.id) delete s.pack.best[it.slot];
  s.scrap = new Decimal(s.scrap).plus(salvageValue(old)).toString();
}

/** What opening the pack would show. Pure: nothing changes until applyHaul. */
export function previewHaul(s: GameState): Haul {
  const upgrades = pendingUpgrades(s);
  const upIds = new Set(upgrades.map((u) => u.item.id));
  let scrap = new Decimal(s.pack.scrap);
  let salvaged = s.pack.salvaged;
  for (const slot of SLOTS) {
    const it = s.pack.best[slot];
    if (it && !upIds.has(it.id)) {
      scrap = scrap.plus(salvageValue(it));
      salvaged++;
    }
  }
  for (const u of upgrades) scrap = scrap.plus(salvageValue(u.old));
  for (const it of s.pack.notable) scrap = scrap.plus(salvageValue(it));
  const notable = s.pack.notable.slice().sort((a, b) => b.rarity - a.rarity || itemScore(b) - itemScore(a));
  return {
    hours: s.pack.hours, depthFrom: s.pack.depthFrom, depthTo: s.depth, finds: s.pack.finds,
    upgrades, notable, salvaged, scrap, trainedH: s.pack.trainedH, biomes: s.pack.biomes.slice(),
  };
}

/** Open the pack: equip every upgrade, salvage the rest, start a fresh trip. */
export function applyHaul(s: GameState, haul: Haul, nowMs: number): void {
  for (const u of haul.upgrades) s.equipped[u.item.slot] = u.item;
  s.scrap = new Decimal(s.scrap).plus(haul.scrap).toString();
  s.pack = emptyPack(nowMs, s.depth);
  s.camped = false;
}

export function packCount(s: GameState): number {
  return s.pack.finds;
}
