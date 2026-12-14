export interface Biome {
  index: number;
  name: string;
  material: string;
  /** Sky-to-floor colours for the dig scene, plus a glint colour. */
  palette: { top: string; mid: string; low: string; floor: string; glint: string; glint2: string };
}

interface Theme {
  name: string;
  material: string;
  palette: Biome['palette'];
}

const THEMES: Theme[] = [
  { name: 'Rootways', material: 'Rootwood', palette: { top: '#2e2216', mid: '#3d2c1c', low: '#4a3622', floor: '#5a4429', glint: '#9bc46a', glint2: '#d9b98f' } },
  { name: 'Pebble Hollows', material: 'Pebblestone', palette: { top: '#2b2826', mid: '#3a3532', low: '#4a443f', floor: '#5a534d', glint: '#d8d0c4', glint2: '#a89f94' } },
  { name: 'Glowcap Grotto', material: 'Glowcap', palette: { top: '#22182e', mid: '#2e2140', low: '#3a2a52', floor: '#463464', glint: '#5fe0d0', glint2: '#c58cff' } },
  { name: 'Old Burrow', material: 'Oldbrick', palette: { top: '#2a1a14', mid: '#3a241a', low: '#4b2f21', floor: '#5c3a28', glint: '#f2a541', glint2: '#e07a4a' } },
  { name: 'Glimmer Veins', material: 'Glimmerstone', palette: { top: '#3b2a3f', mid: '#4a3554', low: '#54406a', floor: '#614c7c', glint: '#8fd3ff', glint2: '#ff9ed2' } },
  { name: 'Underlake', material: 'Tidepearl', palette: { top: '#0f1c26', mid: '#142836', low: '#1a3446', floor: '#204058', glint: '#6ff0ff', glint2: '#b6f7c9' } },
  { name: 'Ember Seams', material: 'Emberglass', palette: { top: '#1c1414', mid: '#2a1a17', low: '#3a1f19', floor: '#4a241b', glint: '#ff8a3d', glint2: '#ffd06b' } },
  { name: 'Fossil Deep', material: 'Amberbone', palette: { top: '#2a2418', mid: '#3a321f', low: '#4a4027', floor: '#5a4e30', glint: '#f2e6c8', glint2: '#ffb347' } },
  { name: 'Brass Vault', material: 'Brassgear', palette: { top: '#221c14', mid: '#30271a', low: '#3f3320', floor: '#4e3f26', glint: '#e8b34a', glint2: '#b8c4c8' } },
  { name: 'Rimeroot', material: 'Rimesilver', palette: { top: '#1e2630', mid: '#28323e', low: '#323e4c', floor: '#3c4a5a', glint: '#e6f4ff', glint2: '#9fc8ff' } },
  { name: 'Sunken City', material: 'Moonmarble', palette: { top: '#141a2a', mid: '#1c2438', low: '#242e46', floor: '#2c3854', glint: '#dfe6ff', glint2: '#7fe0c8' } },
  { name: 'Heartroot', material: 'Heartwood', palette: { top: '#2a1420', mid: '#3a1a2a', low: '#4a2034', floor: '#5a263e', glint: '#ff7ab0', glint2: '#ffd36b' } },
];

const SYLLABLES_A = ['Vel', 'Orr', 'Qui', 'Tam', 'Sel', 'Bry', 'Nox', 'Ash', 'Lum', 'Kel', 'Myr', 'Dra'];
const SYLLABLES_B = ['mite', 'glass', 'stone', 'quartz', 'shale', 'ite', 'wood', 'silver', 'pearl', 'ore', 'bone', 'brass'];

/** Biome k starts at depth 10 k^2. */
export function biomeIndex(depth: number): number {
  return Math.floor(Math.sqrt(Math.max(0, depth) / 10));
}

export function biomeStart(k: number): number {
  return 10 * k * k;
}

export function getBiome(k: number): Biome {
  const theme = THEMES[k % THEMES.length];
  if (k < THEMES.length) return { index: k, ...theme };
  const stratum = Math.floor(k / THEMES.length) + 1;
  const material = SYLLABLES_A[(k * 7) % SYLLABLES_A.length] + SYLLABLES_B[(k * 5 + stratum) % SYLLABLES_B.length];
  const shift = (stratum - 1) * 47;
  const p = theme.palette;
  return {
    index: k,
    name: `${theme.name} · Stratum ${stratum}`,
    material,
    palette: {
      top: hueShift(p.top, shift),
      mid: hueShift(p.mid, shift),
      low: hueShift(p.low, shift),
      floor: hueShift(p.floor, shift),
      glint: hueShift(p.glint, shift),
      glint2: hueShift(p.glint2, shift),
    },
  };
}

function hueShift(hex: string, deg: number): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0;
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  h = (h * 60 + deg + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const to = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

const LAYER_NOUNS = ['Seam', 'Ledge', 'Vein', 'Shelf', 'Pocket', 'Lode', 'Drift', 'Band', 'Hollow', 'Bed', 'Crust', 'Knot'];

/** Layers are 10 depth thick and named after their biome's material. */
export function layerIndex(depth: number): number {
  return Math.floor(Math.max(0, depth) / 10);
}

export function layerName(depth: number): string {
  const L = layerIndex(depth);
  const a = Math.sin(L * 78.233) * 43758.5453;
  const noun = LAYER_NOUNS[Math.floor((a - Math.floor(a)) * LAYER_NOUNS.length)];
  return `${getBiome(biomeIndex(depth)).material} ${noun}`;
}
