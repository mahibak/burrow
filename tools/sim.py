"""Burrow pacing simulator.

All progress is measured in depth. Toughness at depth d is 10^(d/10), and an
item's Power is 10^((depth found + item margin)/10), so "margin" (how far the
party's gear is ahead of the rock, in depth units) is the only quantity that
drives speed:

    speed = K * m_full * u^2        (depth per hour)
    u     = current margin / full margin

A closed dig on frozen gear goes from u = 1 to the camp threshold (u = 0.05)
in ~20h. Opening the pack refreshes all 6 slots; a tapped toast refreshes the
stalest one.

Usage: python3 tools/sim.py
"""
import math
import random

K = 0.95                 # closed dig: u goes 1 -> 0.05 in 19/K = 20h
SLOTS = 6
CAMP_U = 0.05
BASE = 10.0              # fresh 6-slot loadout: 7 + average rarity bonus + roll
TOAST_MEAN_MIN = 2.0     # toasts: random gaps, mean 2 min, clamped 0.5..6 min


def biome(d):
    """Biome k starts at depth 10 k^2."""
    return int(math.sqrt(max(d, 0.0) / 10))


def full_margin(d, trained_h, is_open, since_unpack_h, prefers_open):
    k = biome(d)
    codex = 2.5 * math.sqrt(max(0, k - 1))            # a page completes ~1 biome after entering
    reinforce = 0.6 * math.sqrt(d / 8) if k >= 3 else 0.0  # Bramble joins at biome 3; level ~ d/8
    cog = 1.5 if k >= 8 else 1.0
    training_mult = 2.0 if k >= 3 else 1.0            # Drill Sergeant (tier 3), assumed picked
    training = 5 * math.log10(1 + trained_h * cog * training_mult / 24)

    modules = 1.0 if k >= 1 else 0.0                  # Keen Optics (tier 1)
    overclock = k >= (6 if prefers_open else 9)       # tier 6: first pick at biome 6, other at 9
    night_shift = k >= (9 if prefers_open else 6)
    if is_open and overclock:
        modules += 2
    if not is_open and night_shift:
        modules += 2
    if k >= 7 and since_unpack_h < 2:                 # Big Haul (tier 7)
        modules += 3
    modules += math.sqrt(max(0, k - 8))               # Echo tiers from biome 9

    companions = (1.0 if k >= 11 else 0.0)            # Mossa
    if k >= 12:
        companions += 0.5 * (1 + (k - 12) // 6)       # generated companions
    return BASE + codex + reinforce + training + modules + companions


def simulate(days, is_open_at, catch=0.0, prefers_open=False, dt=1 / 60, marks=(), seed=1):
    """is_open_at(t_hours) -> bool. Each time the app opens, the pack is opened."""
    rnd = random.Random(seed)
    d = trained = t = 0.0
    slots = [0.0] * SLOTS                 # depth at which each slot's item was found
    camped, was_open = False, False
    since_unpack = 99.0
    next_toast = 0.0
    run_start, run_lengths = 0.0, []
    out = {}
    while t < days * 24:
        is_open = is_open_at(t)
        if is_open and not was_open:
            if camped:
                run_lengths.append(camp_time - run_start)
            slots = [d] * SLOTS
            since_unpack, camped, run_start = 0.0, False, t
        was_open = is_open

        mf = full_margin(d, trained, is_open, since_unpack, prefers_open)
        u = max(0.0, sum(mf - (d - s) for s in slots) / SLOTS) / mf
        if camped or u <= CAMP_U:
            if not camped:
                camp_time = t
            camped = True
            trained += dt
        else:
            d += K * mf * u * u * dt
            if is_open and t >= next_toast:
                gap = min(6.0, max(0.5, rnd.expovariate(1 / TOAST_MEAN_MIN)))
                next_toast = t + gap / 60
                if rnd.random() < catch:
                    stalest = min(range(SLOTS), key=lambda j: slots[j])
                    slots[stalest] = d
        t += dt
        since_unpack += dt
        for m in marks:
            if m not in out and t / 24 >= m:
                out[m] = (d, biome(d), mf, trained)
    return out, run_lengths


def always_open_upper_bound(days, dt=0.25):
    """Every slot always fresh (u = 1): the fastest the game can possibly go."""
    d = t = 0.0
    while t < days * 24:
        d += K * full_margin(d, 0.0, True, 99.0, True) * dt
        t += dt
    return d


def window(*spans, period=24):
    return lambda t: any(a <= t % period < b for a, b in spans)


PROFILES = [
    ("Daily, 10 min", window((0, 1 / 6)), 0.0, False, 1 / 12),
    ("Twice daily, 10 min each", window((0, 1 / 6), (12, 12 + 1 / 6)), 0.0, False, 1 / 12),
    ("Daily + 3h TV, catches 30% of toasts", window((0, 1 / 6), (19, 22)), 0.3, True, 1 / 60),
    ("Daily + 3h TV, catches 60% of toasts", window((0, 1 / 6), (19, 22)), 0.6, True, 1 / 60),
    ("Weekly, 10 min", window((0, 1 / 6), period=168), 0.0, False, 1 / 12),
]

if __name__ == "__main__":
    marks = (1, 7, 30, 120, 365)
    for name, fn, catch, prefers_open, dt in PROFILES:
        out, runs = simulate(365, fn, catch, prefers_open, dt, marks)
        print(name)
        for m in marks:
            d, k, mf, h = out[m]
            print(f"  day {m:4}: depth {d:9.0f}  biome {k:3}  power 1e{d / 10:<8.0f}"
                  f"  margin {mf:5.1f}  trained {h:6.0f}h")
        if runs:
            print(f"  closed dig length (median): {sorted(runs)[len(runs) // 2]:.1f}h")
    for years in (1, 10):
        d = always_open_upper_bound(365 * years)
        print(f"Upper bound, open 24/7 with perfect toasts, {years}y: depth {d:.3g}, power 1e{d / 10:.3g}")
    print("break_infinity.js ceiling: ~1e9e15 (depth ~9e16)")
