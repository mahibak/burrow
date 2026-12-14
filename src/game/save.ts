import { newGame, type GameState } from './engine';

const KEY = 'burrow.save.v1';

export function load(nowMs: number): GameState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return parse(raw, nowMs);
  } catch (e) {
    console.warn('Save could not be read, starting fresh', e);
  }
  return newGame(nowMs);
}

export function save(s: GameState): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}

function parse(raw: string, nowMs: number): GameState {
  const s = JSON.parse(raw) as GameState;
  if (s.v !== 1 || !s.equipped || !s.pack) throw new Error('Unknown save format');
  const fresh = newGame(nowMs);
  // Fill fields added after the save was written.
  return {
    ...fresh, ...s,
    settings: { ...fresh.settings, ...s.settings },
    pack: { ...fresh.pack, ...s.pack },
    workshop: { ...fresh.workshop, ...s.workshop, levels: { ...fresh.workshop.levels, ...s.workshop?.levels } },
  };
}

/** Save code for backup: base64 of the JSON. */
export function exportCode(s: GameState): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(s))));
}

export function importCode(code: string, nowMs: number): GameState {
  const raw = decodeURIComponent(escape(atob(code.trim())));
  return parse(raw, nowMs);
}
