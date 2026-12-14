import Decimal from 'break_infinity.js';

/** Plain numbers with commas below a million, then 1.23e45. */
export function fmt(x: Decimal | number, digits = 2): string {
  const d = x instanceof Decimal ? x : new Decimal(x);
  if (d.lt(1e6)) {
    const n = d.toNumber();
    return n < 100 && n % 1 !== 0 ? n.toFixed(1) : Math.floor(n).toLocaleString('en-US');
  }
  const e = d.exponent;
  let m = d.mantissa;
  // mantissa can round up to 10.00
  if (Number(m.toFixed(digits)) >= 10) {
    return `${(m / 10).toFixed(digits)}e${e + 1}`;
  }
  return `${m.toFixed(digits)}e${e}`;
}

export function fmtDepth(depth: number): string {
  return Math.floor(depth).toLocaleString('en-US');
}

export function fmtPct(frac: number): string {
  if (frac >= 1e6) return `+${fmt(frac * 100)}%`;
  return `+${Math.round(frac * 100).toLocaleString('en-US')}%`;
}

export function fmtHours(h: number): string {
  if (h < 1 / 60) return 'moments';
  if (h < 1) return `${Math.round(h * 60)}m`;
  if (h < 48) return `${h < 10 ? h.toFixed(1) : Math.round(h)}h`;
  return `${Math.round(h / 24)}d`;
}
