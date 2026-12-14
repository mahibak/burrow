import type { Biome } from '../game/biomes';
import { RARITY_COLOR } from './art';
import type { Rarity } from '../game/constants';

interface Mote { x: number; y: number; vy: number; r: number; a: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }
interface Glint { x: number; y: number; s: number; c: 0 | 1 }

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

  /** A find flies from the dig face toward the Pack button (bottom-left). */
  burst(rarity: Rarity): void {
    const cx = this.w * 0.5, cy = this.h * 0.66;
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

function wave(t: number, idx: number): number {
  const a = Math.sin(idx * 12.9898) * 43758.5453;
  const ph = a - Math.floor(a);
  return Math.sin(t * Math.PI * 2 * 1.3 + ph * 6.28) * 10 + Math.sin(t * Math.PI * 2 * 3.1 + ph * 3) * 5;
}
