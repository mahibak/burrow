# Burrow: Design

An idle looting game for Android, installed as a PWA. Turbo and his friends dig
forever into the Underneath, and you open the pack to see what they found.

## Pillars

1. **Never lose.** Nothing is ever taken away. There are no streaks, no failure
   and no decay. Being away just means progress waits.
2. **Loot is the payoff.** Opening the pack and seeing upgrades, rares and new
   Codex entries is the best moment of a session.
3. **No management.** Gear equips, salvages and gets reinforced on its own. The
   only choices are between two options, and they're free to change.
4. **Attention is rewarded, never required.** A daily check-in always moves you
   forward. Leaving the app open and tapping toasts is much faster.
5. **Forever.** Pacing is tuned so the numbers keep growing for decades without
   breaking the number library.

## Session shape (5–15 min)

1. **Open the app.** The party is either still digging or waiting at camp. The
   pack shows a badge with how many items are inside.
2. **Open the pack** with a deliberate tap. Never automatic.
3. **Reveal:** upgrades first, then Epic+ items and new Codex entries, then a one-line
   salvage summary, then Bramble's Workshop log.
4. **Equip:** one big tap that equips the best item in every slot and refills
   the margin.
5. **Den time:** pick a new Module if a biome unlocked one, browse the Codex.
6. **Watch the dig** as long as you like. "Found this. Equip?" toasts pop up now
   and then.
7. **Close the app.** The dig carries on offline and the party camps when it
   reaches the wall.

## Core model

All progress is measured in **depth**. Depth is shown as a plain number
("Depth 4,812"); **Power** is the giant number.

- Toughness at depth `d` is `10^(d/10)`.
- An item found at depth `d` has Power `10^((d + item margin)/10)`.
- **Margin** is how far the party's gear is ahead of the rock, in depth units:
  `margin = full margin − (current depth − average depth the equipped items were found at)`.
  +1 margin ≈ ×1.26 Power.
- **Full margin** is the margin of freshly equipped gear. It's the sum of base
  gear (10), Codex, Reinforce, Training, Modules and companions (see below).
- `u = margin / full margin`, between 0 and 1.

**Dig speed:** `speed = 0.95 × full margin × u²` depth per hour.

| Situation | What happens |
|---|---|
| App closed | Loot goes into the pack. Gear is frozen, so `u` falls: `u(t) = 1 / (1/u₀ + 0.95·t)`. |
| `u` ≤ 0.05 (the **wall**) | The party returns to **camp** and **Trains** until you open the pack. That happens about 20h after a full refresh, at every stage of the game. |
| You open the pack | All 6 slots are refreshed, so `u = 1`. |
| App open | Same as closed, except upgrades also show up as toasts. Tapping one refreshes the stalest slot. |

A closed dig covers about half its distance in the first hour after a refresh.
That's why tapping toasts and opening the pack more often both pay off.

### Toasts

- **They come from real finds:** a find that beats its slot by at least +5%
  becomes a toast. As gear falls behind the depth, more finds qualify, so
  toasts come faster when you need them.
- **Random gaps:** on average about 2 minutes, never closer than 30s, never longer than 6 min.
- **One toast at a time.** It shows for **60s** with a countdown bar. Tap it to equip;
  ignore it and it slides into the pack (nothing is lost).
- If several upgrades are waiting, the toast offers the best one.
- **Codex discoveries never appear as toasts.** They're saved for the pack reveal.

### Training

While at camp, the party trains. Training adds a permanent
`5 · log10(1 + trained hours × multipliers / 24)` to full margin. It's small, it
never stops growing, and it means time away is never wasted.

## Pacing (from `tools/sim.py`)

| Habit | Day 7 | Day 30 | Day 120 | Year 1 | Power at year 1 |
|---|---|---|---|---|---|
| Daily, 10 min | depth 87 (biome 2) | 633 (7) | 4,376 (20) | 20,276 (45) | 1e2028 |
| Twice daily | 185 (4) | 1,238 (11) | 8,409 (28) | 40,896 (63) | 1e4090 |
| Daily + 3h TV, 30% of toasts | 348 (5) | 2,627 (16) | 18,180 (42) | 90,866 (95) | 1e9087 |
| Daily + 3h TV, 60% of toasts | 427 (6) | 3,199 (17) | 22,263 (47) | 113,293 (106) | 1e11329 |
| Weekly, 10 min | 10 (0) | 78 (2) | 449 (6) | 1,882 (13) | 1e188 |

- **A closed dig lasts about 19.5h** in every profile.
- **Plain JS numbers (1e308) run out** around day 105 for a daily player and around day 29
  for the TV player. The game celebrates that moment as **"Breaking the bedrock."**
- **Upper bound** (open 24/7, every toast caught): year 1 reaches about depth 2.2e6
  (Power 1e2.2e5), and year 10 about depth 1.3e8 (Power 1e1.3e7). break_infinity.js
  tops out around 1e9e15, so there are thousands of years of headroom.
- **Rule for every permanent bonus:** its margin must grow no faster than the square root of
  depth, biome count or level. Linear margin growth makes depth exponential and breaks the
  number library within a couple of years. Re-run `tools/sim.py` after any balance change.

## On screen, second to second

The economy moves on a scale of hours, so the screen needs its own rhythm on top.

- **Rocks:** a rock rises to Turbo's feet every couple of seconds and he grinds it. Each rock takes
  1 hit with fresh gear and up to 7 near the wall, so a shrinking margin can be seen as well as read.
- **Veins:** a real find waits inside the next rock, which glows in the find's rarity colour. When it
  breaks, the item's name floats up and its icon flies into the Pack; the badge counts it on arrival.
- **Loose Scrap:** digging also picks up Scrap from the rock, `0.1 · 10^(depth/10)` per depth (about a
  fifth of what salvage gives). Plain rocks show it as "+X Scrap" and send bits to the Pack.
- **Layers:** every 10 depth is a named layer ("Oldbrick Ledge") with a short banner and a slight tint
  change. Depth shows metres within the current unit (1 depth = 100 m).
- **Power** counts up to its new value and pulses when it jumps.

## Items

### Slots: 6, all on Turbo

| Slot | How it shows on the sprite |
|---|---|
| Drill | His main tool. Gets bigger and glowier with rarity |
| Visor | Visor glow colour |
| Plating | Body plate tint and trim |
| Treads | Feet and boots |
| Lantern | Light radius and colour in the dig view |
| Charm | A trinket dangling from his pack |

- **No inventory:** 6 equipped items plus the pack. Anything that isn't an upgrade is salvaged automatically.
- **One stat: Power,** shown as `4.2e317` with a comparison like "+38%".
- `item margin = 7 + rarity bonus + roll (0–2)`.

### Rarities

| Rarity | Colour | Chance per drop | Margin bonus |
|---|---|---|---|
| Common | grey | 60% | +0 |
| Uncommon | green | 25% | +1 |
| Rare | blue | 10% | +2 |
| Epic | purple | 4% | +3.5 |
| Legendary | gold | 0.9% | +5 |
| Mythic | prismatic, animated | 0.1%, unlocks at biome 10 | +7 |

- **Drops come per depth dug:** about one every 0.2 depth.
- **Names:** `[biome material] [slot type]`, plus `of [suffix]` at Rare and above, e.g.
  "Glimmerstone Visor of Echoes".
- **Icons:** a game-icons.net silhouette per slot type (CC BY 3.0, credited in the
  app), tinted with the biome's material colour, inside a frame that gets fancier
  with rarity.
- **Relics:** each biome has 2 hand-named, Legendary-only items with their own
  icon and a line of flavour text, e.g. *Grandmother Badger's Spoon: "It has dug
  more tunnels than you."*
- **Cut on purpose:** item sets, affixes and secondary stats.

## Codex

- **One page per biome:** 6 slot entries plus 2 Relics. Finding any rarity fills an
  entry; finding it at Epic, Legendary or Mythic adds stars.
- **Completed pages add permanent full margin:** `2.5 · √(pages completed)`.
- **Pity timer:** missing entries get steadily more likely to drop, so every page
  can be finished.

## Modules (Turbo's skills)

- **You get a new tier of two Modules every time you enter a new biome.**
- **Slot one Module now.** The other unlocks automatically 3 biomes later.
- **Reflash:** change any pick at any time, for free.

| Tier | A | B |
|---|---|---|
| 1 | **Keen Optics:** +1 margin | **Deep Pockets:** +25% drops per depth |
| 2 | **Lucky Circuit:** ×1.5 odds for Rare+ | **Scrap Magnet:** +50% Scrap |
| 3 | **Drill Sergeant:** Training ×2 | **Night Forage:** while at camp, the party still finds an item about every 10 min |
| 4 | **Hold That Thought:** toasts stay up 90s | **Eager Finds:** about 30% more toasts |
| 5 | **Codex Hound:** pity builds 2× faster | **Relic Sense:** Relics ×3 as likely |
| 6 | **Overclock:** +2 margin while the app is open | **Night Shift:** +2 margin while the app is closed |
| 7 | **Fresh Gear:** a tapped toast refreshes 2 slots | **Big Haul:** +3 margin for 2h after opening the pack |
| 8 | **Prism Spark:** Mythics ×2 and unlocked from biome 6 | **Polish:** item roll 1–3 instead of 0–2 |
| 9+ | **Echo tiers:** stronger versions of two earlier Modules, forever. Their effect grows with the square root of the Echo level. | |

*Tier 3 originally had "Second Wind" (camp at 3% margin instead of 5%). The sim
showed it stretched closed digs to about 34h, so daily players never camped and
Training stopped. Night Forage replaced it.*

## Biomes

Biome *k* starts at depth `10·k²`.

| # | Biome | Depth | Material | Look | Event |
|---|---|---|---|---|---|
| 0 | Rootways | 0 | Rootwood | Loam brown, moss green, roots, dust | Start, with Octave and Marcus |
| 1 | Pebble Hollows | 10 | Pebblestone | Warm greys, pebble falls | |
| 2 | Glowcap Grotto | 40 | Glowcap | Purple with teal mushrooms, spores | |
| 3 | Old Burrow | 90 | Oldbrick | Abandoned critter village, lanterns | Bramble joins; Workshop opens |
| 4 | Glimmer Veins | 160 | Glimmerstone | Icy blue and pink crystals, glints | |
| 5 | Underlake | 250 | Tidepearl | Dark water, glowing bubbles | Pip joins |
| 6 | Ember Seams | 360 | Emberglass | Charcoal and lava orange, embers | |
| 7 | Fossil Deep | 490 | Amberbone | Bone and amber, giant ribcages | |
| 8 | Brass Vault | 640 | Brassgear | Rusted brass machines, steam | Cog joins |
| 9 | Rimeroot | 810 | Rimesilver | Pale frost, snow from nowhere | |
| 10 | Sunken City | 1,000 | Moonmarble | Drowned plazas, moonlit statues | Mythics unlock |
| 11 | Heartroot | 1,210 | Heartwood | Glowing world-tree root | Mossa joins |
| 12+ | Strata | 1,440+ | Generated | The 12 themes repeat as *Stratum 2, 3…* with shifted palettes and generated material names | A new companion every 6 biomes |

Entering a biome: a strata band scrolls past, then a title card appears and the new
Module tier and Codex page unlock.

## Companions

Each companion has one passive line and no gear slots.

| Companion | Joins | Passive |
|---|---|---|
| Octave (fox) | start | +15% drops per depth |
| Marcus (cat) | start | ×1.2 odds for Rare+ |
| Bramble (badger smith) | biome 3 | Runs the Workshop |
| Pip (otter) | biome 5 | +30% Scrap |
| Cog (drone) | biome 8 | Training ×1.5 |
| Mossa (mole) | biome 11 | +1 margin |
| Generated companions | every 6 biomes from 12 | +0.5 margin each, or a small drop or Scrap bonus |

## Workshop (Bramble)

It runs automatically. The only control is one switch.

- **Scrap** (a big number) comes from salvage. **Essence** (a small count) comes
  from salvaging Epic+ items.
- **Reinforce:** Scrap is spent automatically on the 6 slots, cheapest first. Levels
  belong to the **slot**, not the item, so swapping gear keeps them. Each level
  costs about 10× the last, and the bonus grows with the square root of the level (the sim uses
  `0.6 · √(depth / 8)` from biome 3, when Bramble joins). Level L → L+1 costs
  `10^(0.8·(L+1))` Scrap; the margin bonus is the mean over slots of `0.6 · √L`.
- **Essence:** Epic 1, Legendary 3, Mythic 8.
- **Commissions:** 10 Essence, 4 hours (offline counts). Epic 85%, Legendary 14%, Mythic 1% (Mythic from biome 10), for the slot with the weakest gear. The finished
  piece goes into the pack, or shows up as a toast if the app is open.
- **Focus switch** (free): **Collection** crafts missing Codex entries first;
  **Power** crafts the best upgrade for the stalest slot.
- The pack reveal includes Bramble's log: *"Drill +12 → +14, 1 Commission delivered."*

## Characters and art

- **Hero: Turbo** (protogen). Charcoal visor with a mint glow `#3DFFA8`, light grey plates
  and deep green accents. The visor shows emotes (^^, >_<, sparkles on Mythic, `?!`).
- **Octave** (fox): the colours from the original drawing.
- **Marcus** (cat): slate-grey tabby, cream muzzle, amber eyes.
- **Portraits:** your drawings in `art/source/`, cleaned and cel-shaded into SVG
  with `tools/vectorize_portrait.py` (Octave is done: `art/portraits/octave.svg`).
- **Dig view sprites:** small chibi SVGs built from parts, matching each portrait's
  palette. One consistent pose set per character.
- **Items:** game-icons.net icons (CC BY 3.0) with tint and frame.
- **UI and particles:** Kenney assets (CC0) where useful.
- **Biomes:** gradients and parallax shapes drawn in code.
- **Barks:** short companion lines while digging ("ooh, shiny"). No story.

## Screens

- **Dig view (home):** vertical cutaway, party at the dig face, biome
  layers scrolling, loot glints, toast area, depth counter and margin bar.
- **Pack:** badge, reveal sequence, Equip.
- **Den:** Modules (tier list, two cards per row, Reflash), Codex, Workshop bench,
  party and companions.
- **Settings:** export or import the save, credits, keep-screen-on toggle.

## Tech

- **Installable PWA** targeting Android Chrome: manifest, service worker, works fully offline.
- **Numbers:** break_infinity.js for Power and Scrap. Depth, Essence and counts use
  plain numbers. Shown with commas below 1e6, then `1.23e45`.
- **Offline progress:** a PWA doesn't run while closed. On open, elapsed time
  is simulated in chunks of about 1h. Within a chunk, a closed dig has a closed-form solution
  (`u(t) = 1/(1/u₀ + K·t)`) because the margin depends only on the *average*
  found-depth of the equipped items.
- **Saves:** IndexedDB, autosaved; export/import as a text code.
- **Screen Wake Lock** while the dig view is open (a toggle), plus a dim
  "campfire" mode.
- **No server for v1,** so no push notifications.

## Open, for later

- The full list of 24 hand-made Relics and the 12 × 6 material and slot names.
- Exact Scrap and Reinforce cost curves, tuned with the sim.
- Marcus and Turbo portraits (need colouring, then the same pipeline).
- Sound: soft dig loop, rarity stingers?
