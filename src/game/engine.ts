import Decimal from 'break_infinity.js';
import { biomeIndex } from './biomes';
import {
  BASE_MARGIN, BRAMBLE_BIOME, CAMP_U, COMMISSION_COST, COMMISSION_HOURS, COMMISSION_ODDS, DROPS_PER_DEPTH,
  ESSENCE_BY_RARITY, K, LOOSE_SCRAP, MAX_U, MYTHIC_BIOME, OCTAVE_DROP_MULT, PACK_NOTABLE_CAP, REINFORCE_COST_EXP,
  REINFORCE_MARGIN, SLOT_LABEL, SLOTS, STEP_H, UPGRADE_MIN, WORKSHOP_LOG_CAP, type Rarity, type Slot,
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
  /** Essence from finds salvaged on this trip, banked when the pack is opened. */
  essence: number;
  /** Names of Bramble's Commissions delivered into the pack on this trip. */
  delivered: string[];
}

export interface Workshop {
  /** Reinforce level per slot. Belongs to the slot, so it stays when gear is swapped. */
  levels: Record<Slot, number>;
  essence: number;
  /** Hours left on the Commission being crafted, or null when the bench is idle. */
  commissionH: number | null;
  log: string[];
}

export interface WorkshopReport {
  reinforced: { slot: Slot; from: number; to: number }[];
  started: boolean;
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
  workshop: Workshop;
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
  essence: number;
  delivered: string[];
}

export interface TickEvents {
  finds: Item[];
  biomesEntered: number[];
  campedNow: boolean;
  delivered: Item[];
  /** Loose Scrap picked up from the rock this tick (already in the pack). */
  loose: Decimal;
}

function emptyPack(nowMs: number, depth: number): Pack {
  return { best: {}, notable: [], finds: 0, salvaged: 0, scrap: '0', sinceMs: nowMs, depthFrom: depth, trainedH: 0, biomes: [], hours: 0, offered: [], essence: 0, delivered: [] };
}

export function newWorkshop(): Workshop {
  const levels = {} as Record<Slot, number>;
  SLOTS.forEach((s) => (levels[s] = 0));
  return { levels, essence: 0, commissionH: null, log: [] };
}

export function newGame(nowMs: number): GameState {
  const equipped = {} as Record<Slot, Item>;
  SLOTS.forEach((s, i) => (equipped[s] = starterItem(i + 1, s)));
  return {
    v: 1, lastTickMs: nowMs, depth: 0, equipped, pack: emptyPack(nowMs, 0), camped: false,
    trainedH: 0, scrap: '0', nextId: SLOTS.length + 1, totalFinds: 0, biome: 0, dropAccum: 0,
    workshop: newWorkshop(),
    settings: { keepAwake: true },
  };
}

// ---- margin model -------------------------------------------------------

export function trainingBonus(trainedH: number): number {
  return 5 * Math.log10(1 + trainedH / 24);
}

export function reinforceMargin(s: GameState): number {
  return SLOTS.reduce((a, k) => a + REINFORCE_MARGIN * Math.sqrt(s.workshop.levels[k]), 0) / SLOTS.length;
}

export function bonusMargin(s: GameState): number {
  return trainingBonus(s.trainedH) + reinforceMargin(s);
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
  const ev: TickEvents = { finds: [], biomesEntered: [], campedNow: false, delivered: [], loose: new Decimal(0) };
  s.pack.hours += hours;
  craft(s, hours, rand, ev);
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
    ev.loose = ev.loose.plus(looseScrap(d0, dd));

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
  if (ev.loose.gt(0)) s.pack.scrap = new Decimal(s.pack.scrap).plus(ev.loose).toString();
  // Keep per-frame event lists small during huge catch-ups; the pack holds the real record.
  if (ev.finds.length > 200) ev.finds = ev.finds.filter((f) => f.rarity >= 2).slice(-50);
  workshopTick(s);
  return ev;
}

/** Loose Scrap for digging from d0 to d0 + dd: the integral of LOOSE_SCRAP·10^(d/10), so step size doesn't matter. */
export function looseScrap(d0: number, dd: number): Decimal {
  if (dd <= 0) return new Decimal(0);
  return Decimal.pow(10, d0 / 10).times(LOOSE_SCRAP * (10 / Math.LN10) * Math.expm1((dd / 10) * Math.LN10));
}

function salvageValue(it: Item): Decimal {
  return itemPower(it).times(0.01 * (1 + it.rarity));
}

function salvageIntoPack(s: GameState, it: Item): void {
  s.pack.salvaged++;
  s.pack.scrap = new Decimal(s.pack.scrap).plus(salvageValue(it)).toString();
  s.pack.essence += ESSENCE_BY_RARITY[it.rarity];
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
export function equipFromPack(s: GameState, it: Item): WorkshopReport {
  const old = s.equipped[it.slot];
  s.equipped[it.slot] = it;
  if (s.pack.best[it.slot]?.id === it.id) delete s.pack.best[it.slot];
  s.scrap = new Decimal(s.scrap).plus(salvageValue(old)).toString();
  s.workshop.essence += ESSENCE_BY_RARITY[old.rarity];
  return workshopTick(s);
}

/** What opening the pack would show. Pure: nothing changes until applyHaul. */
export function previewHaul(s: GameState): Haul {
  const upgrades = pendingUpgrades(s);
  const upIds = new Set(upgrades.map((u) => u.item.id));
  let scrap = new Decimal(s.pack.scrap);
  let salvaged = s.pack.salvaged;
  let essence = s.pack.essence;
  const salvage = (it: Item) => {
    scrap = scrap.plus(salvageValue(it));
    essence += ESSENCE_BY_RARITY[it.rarity];
  };
  for (const slot of SLOTS) {
    const it = s.pack.best[slot];
    if (it && !upIds.has(it.id)) {
      salvage(it);
      salvaged++;
    }
  }
  for (const u of upgrades) salvage(u.old);
  for (const it of s.pack.notable) salvage(it);
  const notable = s.pack.notable.slice().sort((a, b) => b.rarity - a.rarity || itemScore(b) - itemScore(a));
  return {
    hours: s.pack.hours, depthFrom: s.pack.depthFrom, depthTo: s.depth, finds: s.pack.finds,
    upgrades, notable, salvaged, scrap, trainedH: s.pack.trainedH, biomes: s.pack.biomes.slice(),
    essence, delivered: s.pack.delivered.slice(),
  };
}

/** Open the pack: equip every upgrade, salvage the rest, start a fresh trip. */
export function applyHaul(s: GameState, haul: Haul, nowMs: number): WorkshopReport {
  for (const u of haul.upgrades) s.equipped[u.item.slot] = u.item;
  s.scrap = new Decimal(s.scrap).plus(haul.scrap).toString();
  s.workshop.essence += haul.essence;
  s.pack = emptyPack(nowMs, s.depth);
  s.camped = false;
  return workshopTick(s);
}

// ---- Workshop (Bramble) -------------------------------------------------

export function brambleJoined(s: GameState): boolean {
  return s.biome >= BRAMBLE_BIOME;
}

/** Scrap needed to take a slot from `level` to `level + 1`. */
export function reinforceCost(level: number): Decimal {
  return Decimal.pow(10, REINFORCE_COST_EXP * (level + 1));
}

function log(s: GameState, line: string): void {
  s.workshop.log.unshift(line);
  s.workshop.log.length = Math.min(s.workshop.log.length, WORKSHOP_LOG_CAP);
}

/** Bramble spends Scrap on the cheapest slot first, then starts a Commission if there's Essence. */
export function workshopTick(s: GameState): WorkshopReport {
  const report: WorkshopReport = { reinforced: [], started: false };
  if (!brambleJoined(s)) return report;
  const w = s.workshop;
  let scrap = new Decimal(s.scrap);
  const from = { ...w.levels };
  for (let guard = 0; guard < 100000; guard++) {
    const slot = SLOTS.reduce((a, b) => (w.levels[b] < w.levels[a] ? b : a));
    const cost = reinforceCost(w.levels[slot]);
    if (scrap.lt(cost)) break;
    scrap = scrap.minus(cost);
    w.levels[slot]++;
  }
  s.scrap = scrap.toString();
  for (const slot of SLOTS) {
    if (w.levels[slot] > from[slot]) report.reinforced.push({ slot, from: from[slot], to: w.levels[slot] });
  }
  if (report.reinforced.length) {
    log(s, 'Reinforced ' + report.reinforced.map((r) => `${SLOT_LABEL[r.slot]} +${r.from} → +${r.to}`).join(', '));
  }
  if (w.commissionH === null && w.essence >= COMMISSION_COST) {
    w.essence -= COMMISSION_COST;
    w.commissionH = COMMISSION_HOURS;
    report.started = true;
    log(s, 'Started a Commission');
  }
  return report;
}

/** Advance Bramble's Commission; a finished piece goes into the pack like any find. */
function craft(s: GameState, hours: number, rand: Rand, ev: TickEvents): void {
  const w = s.workshop;
  let left = hours;
  while (w.commissionH !== null && left > 0) {
    const step = Math.min(left, w.commissionH);
    w.commissionH -= step;
    left -= step;
    if (w.commissionH > 1e-9) break;
    const stalest = SLOTS.reduce((a, b) => (itemScore(s.equipped[b]) < itemScore(s.equipped[a]) ? b : a));
    const x = rand();
    let rarity: Rarity = x < COMMISSION_ODDS[0] ? 3 : x < COMMISSION_ODDS[0] + COMMISSION_ODDS[1] ? 4 : 5;
    if (rarity === 5 && biomeIndex(s.depth) < MYTHIC_BIOME) rarity = 4;
    const it = makeItem(s.nextId++, rand, s.depth, { slot: stalest, rarity });
    addToPack(s, it);
    s.pack.delivered.push(it.name);
    ev.delivered.push(it);
    log(s, `Finished ${it.name}`);
    w.commissionH = null;
    if (w.essence >= COMMISSION_COST) {
      w.essence -= COMMISSION_COST;
      w.commissionH = COMMISSION_HOURS;
      log(s, 'Started a Commission');
    }
  }
}

export function packCount(s: GameState): number {
  return s.pack.finds;
}
