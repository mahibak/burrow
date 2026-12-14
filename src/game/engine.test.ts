import { describe, expect, it } from 'vitest';
import Decimal from 'break_infinity.js';
import { SLOTS } from './constants';
import {
  advance, applyHaul, bonusMargin, digSpeed, equipFromPack, hoursToCamp, marginU, newGame, pendingUpgrades,
  looseScrap, previewHaul, reinforceCost, workshopTick, type GameState,
} from './engine';
import { makeItem } from './items';
import { fmt } from './format';
import { exportCode, importCode } from './save';

function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A party with fresh, average gear at `depth` (u = 1). */
function freshAt(depth: number): GameState {
  const s = newGame(0);
  s.depth = depth;
  for (const k of SLOTS) s.equipped[k] = { ...s.equipped[k], foundDepth: depth, roll: 3 };
  return s;
}

function hoursUntilCamp(s: GameState, rand = rng()): number {
  let h = 0;
  while (!s.camped && h < 200) {
    advance(s, 0.1, rand);
    h += 0.1;
  }
  return h;
}

describe('closed dig', () => {
  it('reaches the wall in about 20h from fresh gear, at any depth', () => {
    for (const depth of [0, 100, 5000]) {
      const s = freshAt(depth);
      expect(marginU(s)).toBeCloseTo(1, 5);
      const h = hoursUntilCamp(s);
      expect(h).toBeGreaterThan(18.5);
      expect(h).toBeLessThan(21);
    }
  });

  it('predicts camp time with the closed form', () => {
    const s = freshAt(100);
    expect(hoursToCamp(s)).toBeCloseTo(20, 0);
  });

  it('trains at camp instead of digging', () => {
    const s = freshAt(50);
    hoursUntilCamp(s);
    const d = s.depth;
    advance(s, 10, rng(2));
    expect(s.depth).toBe(d);
    expect(s.trainedH).toBeGreaterThan(9.9);
    expect(digSpeed(s)).toBe(0);
  });

  it('gives the same result for one long catch-up as for many small ticks', () => {
    const a = freshAt(200);
    const b = freshAt(200);
    advance(a, 30, rng(3));
    const r = rng(3);
    for (let i = 0; i < 30 * 60; i++) advance(b, 1 / 60, r);
    expect(Math.abs(a.depth - b.depth)).toBeLessThan(0.05);
    expect(a.trainedH).toBeCloseTo(b.trainedH, 1);
  });

  it('picks up loose Scrap while digging, the same however it is stepped', () => {
    expect(looseScrap(100, 10).toNumber()).toBeCloseTo(looseScrap(100, 4).plus(looseScrap(104, 6)).toNumber(), 3);
    const s = freshAt(50);
    const ev = advance(s, 1, rng(4));
    expect(ev.loose.gt(0)).toBe(true);
    expect(new Decimal(s.pack.scrap).gte(ev.loose)).toBe(true);
  });
});

describe('pack', () => {
  it('collects loot, and opening it equips upgrades and wakes the party', () => {
    const s = freshAt(0);
    advance(s, 40, rng(4));
    expect(s.camped).toBe(true);
    expect(s.pack.finds).toBeGreaterThan(20);
    const ups = pendingUpgrades(s);
    expect(ups.length).toBeGreaterThan(0);
    const uBefore = marginU(s);
    const haul = previewHaul(s);
    expect(haul.hours).toBeCloseTo(40, 5);
    applyHaul(s, haul, 1000);
    expect(s.camped).toBe(false);
    expect(s.pack.finds).toBe(0);
    expect(marginU(s)).toBeGreaterThan(uBefore * 5);
    expect(new Decimal(s.scrap).gt(0)).toBe(true);
  });
});

describe('workshop', () => {
  it('waits for Bramble, then reinforces the cheapest slot first', () => {
    const s = freshAt(20); // biome 1: no Bramble yet
    s.biome = 1;
    s.scrap = '1000';
    expect(workshopTick(s).reinforced).toEqual([]);
    s.biome = 3;
    const before = bonusMargin(s);
    const r = workshopTick(s);
    const levels = SLOTS.map((k) => s.workshop.levels[k]);
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThanOrEqual(1);
    expect(r.reinforced.length).toBe(SLOTS.length);
    expect(new Decimal(s.scrap).lt(reinforceCost(Math.min(...levels)))).toBe(true);
    expect(bonusMargin(s)).toBeGreaterThan(before);
    expect(s.workshop.log[0]).toMatch(/^Reinforced/);
  });

  it('turns Epic salvage into Essence and a Commission into an Epic+ find in the pack', () => {
    const s = freshAt(100);
    s.biome = 3;
    const rand = rng(7);
    const epic = makeItem(999, rand, 90, { slot: 'drill', rarity: 3 });
    s.equipped.drill = epic;
    // A better drill replaces the Epic one: the Epic gets salvaged for Essence.
    const better = makeItem(1000, rand, 120, { slot: 'drill', rarity: 0 });
    s.pack.best.drill = better;
    s.workshop.essence = 9;
    const r = equipFromPack(s, better);
    expect(r.started).toBe(true);
    expect(s.workshop.essence).toBe(0);
    expect(s.workshop.commissionH).toBe(4);
    const ev = advance(s, 4.01, rand);
    expect(ev.delivered.length).toBe(1);
    expect(ev.delivered[0].rarity).toBeGreaterThanOrEqual(3);
    expect(s.pack.delivered).toEqual([ev.delivered[0].name]);
    expect(s.workshop.commissionH).toBeNull();
    expect(previewHaul(s).delivered.length).toBe(1);
  });

  it('banks pack Essence when the pack is opened', () => {
    const s = freshAt(100);
    s.biome = 3;
    s.pack.notable.push(makeItem(5000, rng(3), 50, { slot: 'charm', rarity: 4 }));
    const h = previewHaul(s);
    expect(h.essence).toBe(3);
    applyHaul(s, h, 0);
    expect(s.workshop.essence).toBe(3);
  });
});

describe('save and format', () => {
  it('fills in the Workshop for a save made before it existed', () => {
    const old = JSON.parse(JSON.stringify(newGame(0)));
    delete old.workshop;
    delete old.pack.essence;
    const s = importCode(btoa(JSON.stringify(old)), 0);
    expect(s.workshop.levels.drill).toBe(0);
    expect(s.workshop.commissionH).toBeNull();
    expect(s.pack.essence).toBe(0);
  });

  it('round-trips a save code', () => {
    const s = freshAt(10);
    advance(s, 5, rng(5));
    const back = importCode(exportCode(s), 0);
    expect(back.depth).toBe(s.depth);
    expect(back.pack.finds).toBe(s.pack.finds);
  });

  it('formats big numbers', () => {
    expect(fmt(1234)).toBe('1,234');
    expect(fmt(new Decimal('2.41e23'))).toBe('2.41e23');
    expect(fmt(Decimal.pow(10, 1e6))).toBe('1.00e1000000');
  });
});
