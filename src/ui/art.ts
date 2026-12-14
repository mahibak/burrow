import type { Rarity, Slot } from '../game/constants';

/** Rarity colours on the dark Lantern background: [border/accent, tile background, icon stroke]. */
export const RARITY_COLOR: Record<Rarity, { accent: string; bg: string; ink: string; label: string }> = {
  0: { accent: '#a8a29a', bg: '#2e2925', ink: '#d6d0c8', label: '#c9c2b8' },
  1: { accent: '#5fd068', bg: '#1d2a1e', ink: '#a6eaa9', label: '#7fe089' },
  2: { accent: '#4aa3ff', bg: '#1b2634', ink: '#a9d3ff', label: '#7fc0ff' },
  3: { accent: '#b77bff', bg: '#241a33', ink: '#dcc2ff', label: '#c9a3ff' },
  4: { accent: '#ffc23d', bg: '#2e2210', ink: '#ffe08a', label: '#ffcf5c' },
  5: { accent: '#ff7ad9', bg: '#331a2c', ink: '#ffc2ee', label: '#ff9fe4' },
};

const ICON_PATHS: Record<Slot, string> = {
  drill: '<path d="M3 12h6l10-5v10L9 12"/><path d="M13 9.5v5"/><path d="M16 8.5v7"/>',
  visor: '<rect x="3" y="7" width="18" height="10" rx="5"/><path d="M8 12l1.5-1.5L11 12M13 12l1.5-1.5L16 12"/>',
  plating: '<path d="M5 6h14v8a7 7 0 0 1-14 0z"/><path d="M9 11h6M10 14h4"/>',
  treads: '<rect x="4" y="14" width="16" height="6" rx="3"/><path d="M7 14V9h10v5"/><path d="M8 17h.01M12 17h.01M16 17h.01"/>',
  lantern: '<path d="M9 3h6l-1 3h-4z"/><path d="M8 6h8l2 4v8a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-8z"/><path d="M12 11v5"/>',
  charm: '<circle cx="12" cy="10" r="4"/><path d="M12 14v7M9 18h6"/><path d="M12 3v3"/>',
};

export function slotIcon(slot: Slot, color: string, size = 24): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[slot]}</svg>`;
}

export type TurboMood = 'dig' | 'happy' | 'wow' | 'sleep';

const VISOR_EYES: Record<TurboMood, string> = {
  dig: '<path d="M44 48 l8 -8 l8 8 M70 48 l8 -8 l8 8" stroke="#3dffa8" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  happy: '<path d="M44 42 l4 4 l4 -4 l4 4 M72 42 l4 4 l4 -4 l4 4" stroke="#3dffa8" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  wow: '<path d="M52 36 l3 6 l6 1 l-5 4 l1 6 l-5 -3 l-5 3 l1 -6 l-5 -4 l6 -1z M80 36 l3 6 l6 1 l-5 4 l1 6 l-5 -3 l-5 3 l1 -6 l-5 -4 l6 -1z" fill="#3dffa8"/>',
  sleep: '<path d="M44 46 h16 M70 46 h16" stroke="#3dffa8" stroke-width="4" stroke-linecap="round"/>',
};

/** Turbo, the protogen hero. Charcoal visor, mint glow, light grey plates, deep green accents. */
export function turbo(mood: TurboMood, drillColor = '#ffd08a'): string {
  return `<svg viewBox="0 0 120 140" role="img" aria-label="Turbo" class="sprite-svg">
  <path d="M22 96 C-6 90 -4 62 14 58 C10 74 24 84 34 86Z" fill="#cfd6d3" stroke="#2b3a33" stroke-width="2.5"/>
  <rect x="34" y="70" width="44" height="44" rx="16" fill="#e8ece9" stroke="#2b3a33" stroke-width="2.5"/>
  <path d="M42 96 h28 M44 103 h24" stroke="#2f7a52" stroke-width="3" stroke-linecap="round"/>
  <rect x="38" y="110" width="12" height="18" rx="5" fill="#cfd6d3" stroke="#2b3a33" stroke-width="2.5"/>
  <rect x="62" y="110" width="12" height="18" rx="5" fill="#cfd6d3" stroke="#2b3a33" stroke-width="2.5"/>
  <path d="M30 28 L22 2 L46 20Z" fill="#e8ece9" stroke="#2b3a33" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M82 20 L98 0 L96 30Z" fill="#e8ece9" stroke="#2b3a33" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M27 14 L36 20 M90 10 L92 22" stroke="#2f7a52" stroke-width="2.5"/>
  <rect x="20" y="16" width="84" height="60" rx="26" fill="#e8ece9" stroke="#2b3a33" stroke-width="2.5"/>
  <rect x="30" y="26" width="72" height="38" rx="18" fill="#1b2220"/>
  ${VISOR_EYES[mood]}
  <g class="drill"><path d="M78 92 L112 104 L78 114Z" fill="${drillColor}" stroke="#2b3a33" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M88 97 l2 14 M98 100 l2 8" stroke="#2b3a33" stroke-width="2"/></g>
</svg>`;
}

export function octave(): string {
  return `<svg viewBox="0 0 64 70" role="img" aria-label="Octave" class="sprite-svg">
  <path d="M12 26 L8 2 L26 16Z M52 26 L56 2 L38 16Z" fill="#c65a1e" stroke="#2b1a12" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M12 22 L10 8 L20 16Z M52 22 L54 8 L44 16Z" fill="#d38f6a"/>
  <ellipse cx="32" cy="32" rx="24" ry="20" fill="#c65a1e" stroke="#2b1a12" stroke-width="2.5"/>
  <path d="M14 38 C22 52 42 52 50 38 C42 44 22 44 14 38Z" fill="#eef0ec"/>
  <circle cx="24" cy="30" r="3.5" fill="#2a3cb8"/><circle cx="40" cy="30" r="3.5" fill="#2a3cb8"/>
  <circle cx="25" cy="29" r="1.2" fill="#fff"/><circle cx="41" cy="29" r="1.2" fill="#fff"/>
  <rect x="20" y="52" width="24" height="16" rx="8" fill="#c65a1e" stroke="#2b1a12" stroke-width="2.5"/>
</svg>`;
}

export function marcus(): string {
  return `<svg viewBox="0 0 64 70" role="img" aria-label="Marcus" class="sprite-svg">
  <path d="M12 24 L10 4 L28 16Z M52 24 L54 4 L36 16Z" fill="#7d8794" stroke="#22262b" stroke-width="2.5" stroke-linejoin="round"/>
  <ellipse cx="32" cy="32" rx="24" ry="20" fill="#7d8794" stroke="#22262b" stroke-width="2.5"/>
  <path d="M22 40 C28 46 36 46 42 40" fill="none" stroke="#f1e6cf" stroke-width="7" stroke-linecap="round"/>
  <circle cx="24" cy="30" r="3.5" fill="#d99a2b"/><circle cx="40" cy="30" r="3.5" fill="#d99a2b"/>
  <path d="M26 16 l2 6 M32 14 v7 M38 16 l-2 6" stroke="#55606b" stroke-width="2"/>
  <rect x="20" y="52" width="24" height="16" rx="8" fill="#7d8794" stroke="#22262b" stroke-width="2.5"/>
</svg>`;
}

/** Bramble the badger, the party's smith. */
export function bramble(): string {
  return `<svg viewBox="0 0 64 74" role="img" aria-label="Bramble" class="sprite-svg">
  <defs><linearGradient id="br-fur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b5550"/><stop offset="1" stop-color="#37322e"/></linearGradient></defs>
  <rect x="17" y="50" width="30" height="22" rx="9" fill="url(#br-fur)" stroke="#1d1a18" stroke-width="2.5"/>
  <path d="M23 52 h18 v18 h-18z" fill="#8a5a33" stroke="#1d1a18" stroke-width="2"/>
  <circle cx="13" cy="20" r="6" fill="#4a4440" stroke="#1d1a18" stroke-width="2.5"/>
  <circle cx="51" cy="20" r="6" fill="#4a4440" stroke="#1d1a18" stroke-width="2.5"/>
  <path d="M32 8 C48 8 56 20 54 32 C52 44 42 50 32 50 C22 50 12 44 10 32 C8 20 16 8 32 8Z" fill="url(#br-fur)" stroke="#1d1a18" stroke-width="2.5"/>
  <path d="M32 9 C36 9 38 14 38 24 C38 34 36 42 32 48 C28 42 26 34 26 24 C26 14 28 9 32 9Z" fill="#f2ece0"/>
  <path d="M14 26 C18 22 22 24 24 30 C20 34 16 32 14 26Z M50 26 C46 22 42 24 40 30 C44 34 48 32 50 26Z" fill="#1d1a18"/>
  <circle cx="21" cy="29" r="2.6" fill="#f7d27c"/><circle cx="43" cy="29" r="2.6" fill="#f7d27c"/>
  <ellipse cx="32" cy="45" rx="4" ry="3" fill="#1d1a18"/>
  <path d="M48 58 l10 -10" stroke="#8a6a48" stroke-width="3.5" stroke-linecap="round"/>
  <rect x="53" y="40" width="10" height="7" rx="1.5" transform="rotate(45 58 43.5)" fill="#9aa3ad" stroke="#1d1a18" stroke-width="2"/>
</svg>`;
}

export function campfire(): string {
  return `<svg viewBox="0 0 60 40" aria-hidden="true" class="sprite-svg">
  <path d="M8 36 L52 30 M8 30 L52 36" stroke="#6b4426" stroke-width="5" stroke-linecap="round"/>
  <path class="flame" d="M30 30 C18 26 22 14 28 6 C30 14 36 12 36 6 C44 16 42 28 30 30Z" fill="#f2a541"/>
  <path class="flame" d="M30 30 C24 27 26 20 30 15 C33 20 36 24 30 30Z" fill="#ffe08a"/>
</svg>`;
}

export const ICON = {
  pack: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l-1 12H7z"/><path d="M9 8a3 3 0 0 1 6 0"/></svg>',
  gear: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h6l10-5v10L9 12"/></svg>',
  den: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18"/><path d="M5 20a7 7 0 0 1 14 0"/><path d="M10 20a2 2 0 0 1 4 0"/></svg>',
  close: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
