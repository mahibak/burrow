import type { Biome } from '../game/biomes';
import { RARITY_COLOR } from './art';
import type { Rarity } from '../game/constants';
import type { Item } from '../game/items';

interface Mote { x: number; y: number; vy: number; r: number; a: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }
interface Glint { x: number; y: number; s: number; c: 0 | 1 }
interface Rock {
  x: number; y: number; ty: number; r: number;
  hits: number; hp: number; nextHit: number; shake: number; t: number;
  pts: number[]; cracks: { a: number; len: number; kink: number }[];
}
interface Bit { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number; t: number; dur: number; color: string; size: number; rot: number }

/** Seconds between Turbo's hits on a rock. */
const HIT_S = 0.42;
const TINTS = ['rgba(255,170,90,0.07)', 'rgba(90,150,255,0.07)', 'rgba(0,0,0,0.14)', 'rgba(190,120,255,0.07)', 'rgba(120,255,170,0.05)'];

/** The dig cutaway, drawn on a canvas behind the sprite layer. */
export class Scene {
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private scroll = 0;
  private motes: Mote[] = [];
  private sparks: Spark[] = [];
  private glints: Glint[] = [];
  private biome: Biome;
  private prevBiome: Biome | null = null;
  private fade = 1;
  digging = true;
  /** 0..1.5, how fast the scenery scrolls. */
  pace = 1;
  /** Hits a rock takes: 1 with fresh gear, more as the party nears the wall. */
  hardness = 1;
  /** Where loot flies to (the Pack button), in canvas coordinates. */
  target: () => { x: number; y: number } = () => ({ x: 0, y: this.h + 40 });
  /** A rock broke: `items` are the finds it held (may be empty). */
  onBreak: (x: number, y: number, items: Item[]) => void = () => {};
  onBitArrive: () => void = () => {};
  private rock: Rock | null = null;
  private rockWait = 1.2;
  private queue: Item[] = [];
  private bits: Bit[] = [];
  private tint = TINTS[0];
  private prevTint: string | null = null;
  private tintFade = 1;
  private layer = -1;

  constructor(private canvas: HTMLCanvasElement, biome: Biome) {
    this.ctx = canvas.getContext('2d')!;
    this.biome = biome;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    for (let i = 0; i < 40; i++) this.motes.push(this.newMote(true));
    for (let i = 0; i < 18; i++) this.glints.push({ x: Math.random(), y: Math.random() * 2, s: 6 + Math.random() * 10, c: Math.random() < 0.5 ? 0 : 1 });
  }

  setBiome(b: Biome): void {
    if (b.index === this.biome.index) return;
    this.prevBiome = this.biome;
    this.biome = b;
    this.fade = 0;
  }

  /** A find waits in the next rock, which shows a vein, until Turbo breaks it open. */
  enqueue(it: Item): void {
    this.queue.push(it);
  }

  /** The pack was opened: anything still in the rock is already in the haul. */
  clearQueue(): number {
    const n = this.queue.length;
    this.queue = [];
    return n;
  }

  setLayer(n: number): void {
    if (n === this.layer) return;
    const first = this.layer < 0;
    this.layer = n;
    this.prevTint = first ? null : this.tint;
    this.tint = TINTS[n % TINTS.length];
    this.tintFade = first ? 1 : 0;
  }

  /** A find flies from the dig face toward the Pack button (bottom-left). */
  burst(rarity: Rarity, at?: { x: number; y: number }): void {
    const cx = at?.x ?? this.w * 0.5, cy = at?.y ?? this.h * 0.66;
    const n = 4 + rarity * 4;
    const color = RARITY_COLOR[rarity].accent;
    for (let i = 0; i < n; i++) {
      const life = 1.1 + Math.random() * 0.6;
      this.sparks.push({
        x: cx + (Math.random() - 0.5) * 30, y: cy, vx: (-0.3 - Math.random() * 0.25) * this.w / life,
        vy: (0.25 + Math.random() * 0.15) * this.h / life - 220, life, max: life, color, size: 2 + rarity * 0.8 + Math.random() * 2,
      });
    }
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = this.canvas.getBoundingClientRect();
    this.w = r.width;
    this.h = r.height;
    this.canvas.width = Math.round(r.width * dpr);
    this.canvas.height = Math.round(r.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private newMote(anywhere = false): Mote {
    return { x: Math.random() * this.w, y: anywhere ? Math.random() * this.h : this.h + 5, vy: 4 + Math.random() * 10, r: 0.8 + Math.random() * 1.6, a: 0.2 + Math.random() * 0.4 };
  }

  frame(dtSec: number): void {
    const { ctx, w, h } = this;
    if (!w || !h) return;
    if (this.digging) this.scroll += dtSec * 10 * Math.max(0.25, this.pace);
    this.fade = Math.min(1, this.fade + dtSec / 2.5);

    this.drawStrata(this.prevBiome && this.fade < 1 ? this.prevBiome : this.biome, 1);
    if (this.prevBiome && this.fade < 1) this.drawStrata(this.biome, this.fade);
    this.tintFade = Math.min(1, this.tintFade + dtSec / 2.5);
    if (this.prevTint && this.tintFade < 1) {
      ctx.globalAlpha = 1 - this.tintFade;
      ctx.fillStyle = this.prevTint;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = this.tintFade;
    ctx.fillStyle = this.tint;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;

    const p = this.biome.palette;
    // glints embedded in the rock, scrolling with it
    const period = h * 2;
    for (const g of this.glints) {
      const y = (((g.y * h - this.scroll) % period) + period) % period - h * 0.2;
      if (y < -20 || y > h + 20) continue;
      const x = g.x * w;
      if (Math.abs(x - w / 2) < 40 && y < h * 0.62) continue; // keep the shaft clear
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = g.c ? p.glint2 : p.glint;
      ctx.beginPath();
      ctx.moveTo(x - g.s * 0.5, y + g.s);
      ctx.lineTo(x, y - g.s);
      ctx.lineTo(x + g.s * 0.5, y + g.s);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // the shaft the party has dug
    ctx.fillStyle = 'rgba(20, 12, 10, 0.45)';
    ctx.fillRect(w / 2 - 30, 0, 60, h * 0.6);

    // lantern glow around the party
    const glow = ctx.createRadialGradient(w / 2, h * 0.66, 10, w / 2, h * 0.66, Math.max(w, h) * 0.45);
    glow.addColorStop(0, this.digging ? 'rgba(242,165,65,0.30)' : 'rgba(255,140,60,0.38)');
    glow.addColorStop(1, 'rgba(242,165,65,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    this.updateRock(dtSec);
    if (this.rock) this.drawRock(this.rock);

    // dust motes
    ctx.fillStyle = '#ffd08a';
    for (const m of this.motes) {
      m.y -= m.vy * dtSec;
      if (m.y < -5) Object.assign(m, this.newMote());
      ctx.globalAlpha = m.a;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // loot sparks
    for (const s of this.sparks) {
      s.life -= dtSec;
      s.vy += 260 * dtSec;
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      ctx.globalAlpha = Math.max(0, s.life / s.max);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    ctx.globalAlpha = 1;

    // scrap bits flying to the pack
    for (const b of this.bits) {
      b.t += dtSec;
      const k = Math.min(1, b.t / b.dur);
      const e = k * k;
      const x = (1 - e) * (1 - e) * b.x0 + 2 * (1 - e) * e * b.cx + e * e * b.x1;
      const y = (1 - e) * (1 - e) * b.y0 + 2 * (1 - e) * e * b.cy + e * e * b.y1;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(b.rot + b.t * 8);
      ctx.fillStyle = b.color;
      ctx.fillRect(-b.size / 2, -b.size / 2, b.size, b.size);
      ctx.restore();
      if (k >= 1) this.onBitArrive();
    }
    this.bits = this.bits.filter((b) => b.t < b.dur);
  }

  // ---- rocks ----------------------------------------------------------------

  private updateRock(dt: number): void {
    if (!this.digging) {
      this.rock = null;
      this.rockWait = 1;
      return;
    }
    if (!this.rock) {
      this.rockWait -= dt;
      if (this.rockWait <= 0) this.spawnRock();
      return;
    }
    const r = this.rock;
    r.t += dt;
    r.y += (r.ty - r.y) * Math.min(1, dt * 6);
    r.shake = Math.max(0, r.shake - dt * 5);
    if (Math.abs(r.y - r.ty) < 4) {
      r.nextHit -= dt;
      if (r.nextHit <= 0) {
        r.nextHit = HIT_S;
        this.hit(r);
      }
    }
  }

  private spawnRock(): void {
    const big = this.queue.length > 0;
    const r = (big ? 26 : 19) + Math.random() * 5;
    const hits = Math.max(1, Math.round(this.hardness));
    const pts = Array.from({ length: 9 }, () => 0.78 + Math.random() * 0.28);
    const cracks = Array.from({ length: 5 }, (_, i) => ({ a: (i / 5) * Math.PI * 2 + Math.random() * 0.8, len: 0.6 + Math.random() * 0.35, kink: (Math.random() - 0.5) * 0.9 }));
    this.rock = {
      x: this.w / 2 + (Math.random() - 0.5) * 18, y: this.h + r + 10, ty: this.h * 0.66 + 50 + r * 0.4, r,
      hits, hp: hits, nextHit: 0.15, shake: 0, t: 0, pts, cracks,
    };
  }

  private hit(r: Rock): void {
    r.hp--;
    r.shake = 1;
    const p = this.biome.palette;
    for (let i = 0; i < 5; i++) {
      const life = 0.35 + Math.random() * 0.3;
      this.sparks.push({
        x: r.x + (Math.random() - 0.5) * r.r, y: r.y - r.r * 0.6, vx: (Math.random() - 0.5) * 160, vy: -120 - Math.random() * 120,
        life, max: life, color: i < 2 ? '#ffd08a' : p.floor, size: 1.5 + Math.random() * 2,
      });
    }
    if (r.hp <= 0) this.breakRock(r);
  }

  private breakRock(r: Rock): void {
    const p = this.biome.palette;
    for (let i = 0; i < 14; i++) {
      const life = 0.5 + Math.random() * 0.4;
      const a = Math.random() * Math.PI * 2;
      const v = 80 + Math.random() * 160;
      this.sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life, max: life, color: Math.random() < 0.5 ? p.floor : p.low, size: 2 + Math.random() * 3 });
    }
    const items = this.queue;
    this.queue = [];
    if (items.length) this.burst(Math.max(...items.map((i) => i.rarity)) as Rarity, { x: r.x, y: r.y });
    const t = this.target();
    const nBits = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < nBits; i++) {
      this.bits.push({
        x0: r.x + (Math.random() - 0.5) * r.r, y0: r.y, cx: r.x + (Math.random() - 0.5) * 120, cy: r.y - 90 - Math.random() * 70,
        x1: t.x + (Math.random() - 0.5) * 20, y1: t.y, t: -i * 0.08, dur: 0.75 + Math.random() * 0.3,
        color: Math.random() < 0.5 ? p.glint : p.glint2, size: 3 + Math.random() * 2.5, rot: Math.random() * 6,
      });
    }
    this.onBreak(r.x, r.y, items);
    this.rock = null;
    this.rockWait = 0.3 + Math.random() * 0.5;
  }

  private drawRock(r: Rock): void {
    const { ctx } = this;
    const p = this.biome.palette;
    const dx = Math.sin(r.t * 70) * r.shake * 3;
    ctx.save();
    ctx.translate(r.x + dx, r.y);
    const shape = () => {
      ctx.beginPath();
      r.pts.forEach((m, i) => {
        const a = (i / r.pts.length) * Math.PI * 2;
        const x = Math.cos(a) * r.r * m, y = Math.sin(a) * r.r * m * 0.82;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
    };
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, r.r * 0.75, r.r * 0.95, r.r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    shape();
    const g = ctx.createLinearGradient(-r.r, -r.r, r.r, r.r);
    g.addColorStop(0, mix(p.floor, '#f6ead7', 0.38));
    g.addColorStop(0.6, mix(p.floor, '#f6ead7', 0.15));
    g.addColorStop(1, p.low);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,230,190,0.12)';
    ctx.beginPath();
    ctx.ellipse(-r.r * 0.3, -r.r * 0.35, r.r * 0.45, r.r * 0.22, -0.5, 0, Math.PI * 2);
    ctx.fill();
    // a vein shows there's a find inside
    if (this.queue.length) {
      const best = Math.max(...this.queue.map((i) => i.rarity)) as Rarity;
      const c = RARITY_COLOR[best].accent;
      ctx.save();
      shape();
      ctx.clip();
      ctx.shadowColor = c;
      ctx.shadowBlur = 10 + Math.sin(r.t * 5) * 4;
      ctx.fillStyle = c;
      for (const [x, y, s] of [[-0.35, 0.05, 0.32], [0.15, -0.2, 0.26], [0.3, 0.25, 0.2]] as const) {
        ctx.beginPath();
        ctx.moveTo((x - s * 0.5) * r.r, (y + s) * r.r);
        ctx.lineTo(x * r.r, (y - s) * r.r);
        ctx.lineTo((x + s * 0.5) * r.r, (y + s) * r.r);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    shape();
    ctx.strokeStyle = 'rgba(15,8,5,0.75)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // cracks grow with each hit
    const shown = Math.ceil(((r.hits - r.hp) / r.hits) * r.cracks.length);
    ctx.strokeStyle = 'rgba(15,8,5,0.85)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < shown; i++) {
      const c = r.cracks[i];
      const mx = Math.cos(c.a + c.kink) * r.r * c.len * 0.5, my = Math.sin(c.a + c.kink) * r.r * c.len * 0.4;
      ctx.beginPath();
      ctx.moveTo(0, -r.r * 0.1);
      ctx.lineTo(mx, my);
      ctx.lineTo(Math.cos(c.a) * r.r * c.len, Math.sin(c.a) * r.r * c.len * 0.8);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawStrata(b: Biome, alpha: number): void {
    const { ctx, w, h } = this;
    const p = b.palette;
    const colors = [p.top, p.mid, p.low, p.floor];
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.top;
    ctx.fillRect(0, 0, w, h);
    const band = h / 3;
    const off = this.scroll % band;
    const firstIndex = Math.floor(this.scroll / band);
    for (let i = -1; i < 5; i++) {
      const idx = firstIndex + i;
      const y0 = i * band - off;
      ctx.fillStyle = colors[((idx % 4) + 4) % 4];
      ctx.beginPath();
      ctx.moveTo(0, y0 + band * 2);
      ctx.lineTo(0, y0 + wave(0, idx));
      for (let x = 0; x <= w; x += 12) ctx.lineTo(x, y0 + wave(x / w, idx));
      ctx.lineTo(w, y0 + band * 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

/** Blend two #rrggbb colours. */
function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

function wave(t: number, idx: number): number {
  const a = Math.sin(idx * 12.9898) * 43758.5453;
  const ph = a - Math.floor(a);
  return Math.sin(t * Math.PI * 2 * 1.3 + ph * 6.28) * 10 + Math.sin(t * Math.PI * 2 * 3.1 + ph * 3) * 5;
}
