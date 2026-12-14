// Pacing constants. They must match tools/sim.py: re-run the sim after changing any.

/** speed = K * fullMargin * u^2 depth/h; a closed dig on frozen gear goes u 1 -> 0.05 in ~20h. */
export const K = 0.95;
/** Party camps (and trains) when u drops to this. */
export const CAMP_U = 0.05;
/** Reference margin of a typical fresh 6-slot loadout. */
export const BASE_MARGIN = 10;
/** u is capped so an unusually lucky loadout can't run away. */
export const MAX_U = 1.5;

/** item margin = ITEM_BASE + rarity bonus + roll (0..2) */
export const ITEM_BASE = 7;
export const ROLL_MAX = 2;

/** Drops per depth dug (one every 0.2 depth). */
export const DROPS_PER_DEPTH = 5;

/** A find must beat its slot by this much (in depth units) to count as an upgrade: +5% power. */
export const UPGRADE_MIN = 10 * Math.log10(1.05);

/** Toasts: random gaps between offers (minutes) and how long one stays up (seconds). */
export const TOAST_GAP_MEAN_MIN = 2;
export const TOAST_GAP_MIN_MIN = 0.5;
export const TOAST_GAP_MAX_MIN = 6;
export const TOAST_SECONDS = 60;

/** Simulation sub-step while digging (hours). */
export const STEP_H = 1 / 60;

/** Kept "rare finds" in the pack (Epic+ that weren't upgrades). */
export const PACK_NOTABLE_CAP = 24;

export const SLOTS = ['drill', 'visor', 'plating', 'treads', 'lantern', 'charm'] as const;
export type Slot = (typeof SLOTS)[number];

export const SLOT_LABEL: Record<Slot, string> = {
  drill: 'Drill',
  visor: 'Visor',
  plating: 'Plating',
  treads: 'Treads',
  lantern: 'Lantern',
  charm: 'Charm',
};

export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic'] as const;
export type Rarity = 0 | 1 | 2 | 3 | 4 | 5;
export const RARITY_ODDS = [0.6, 0.25, 0.1, 0.04, 0.009, 0.001];
export const RARITY_BONUS = [0, 1, 2, 3.5, 5, 7];
export const MYTHIC_BIOME = 10;

/** Companion passives (v1: the starting two). */
export const OCTAVE_DROP_MULT = 1.15;
export const MARCUS_RARE_MULT = 1.2;

/** Workshop (Bramble). Reinforce level L -> L+1 costs 10^(REINFORCE_COST_EXP * (L+1)) Scrap. */
export const BRAMBLE_BIOME = 3;
export const REINFORCE_COST_EXP = 0.8;
/** Each slot adds REINFORCE_MARGIN * sqrt(level); the party gets the average over slots. */
export const REINFORCE_MARGIN = 0.6;
/** Essence from salvaging each rarity. */
export const ESSENCE_BY_RARITY = [0, 0, 0, 1, 3, 8];
export const COMMISSION_COST = 10;
export const COMMISSION_HOURS = 4;
/** Commission rarity odds: Epic, Legendary, Mythic (Mythic only from MYTHIC_BIOME). */
export const COMMISSION_ODDS = [0.85, 0.14, 0.01];
export const WORKSHOP_LOG_CAP = 12;

// ---- Loose Scrap ----------------------------------------------------------
/** Scrap picked up from the rock itself while digging, per depth, as a share of 10^(depth/10).
 *  About a fifth of what salvage gives, so it changes pacing very little; it keeps numbers moving on screen. */
export const LOOSE_SCRAP = 0.1;
