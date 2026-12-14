import Decimal from 'break_infinity.js';
import { biomeIndex, getBiome, layerIndex, layerName } from '../game/biomes';
import { BRAMBLE_BIOME, CAMP_U, COMMISSION_COST, COMMISSION_HOURS, RARITIES, SLOT_LABEL, SLOTS, TOAST_GAP_MAX_MIN, TOAST_GAP_MEAN_MIN, TOAST_GAP_MIN_MIN, TOAST_SECONDS } from '../game/constants';
import {
  advance, applyHaul, brambleJoined, digSpeed, equipFromPack, hoursToCamp, marginU, packCount, partyPower,
  pendingUpgrades, powerGain, previewHaul, reinforceCost, reinforceMargin, type GameState, type WorkshopReport,
} from '../game/engine';
import { fmt, fmtDepth, fmtHours, fmtPct } from '../game/format';
import { itemPower, type Item } from '../game/items';
import { exportCode, importCode } from '../game/save';
import { bramble, campfire, ICON, marcus, octave, RARITY_COLOR, slotIcon, turbo, type TurboMood } from './art';
import { Scene } from './scene';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const BARKS_DIG = [
  ['octave', 'smells like treasure down here'], ['marcus', 'mind the tail, Turbo'], ['octave', 'left a bit… no, other left'],
  ['marcus', 'is that a pebble or a snack?'], ['octave', 'deeper!'], ['marcus', 'I could nap on this rock'],
  ['octave', 'I hear something shiny'], ['marcus', 'dirt in my whiskers again'],
] as const;
const BARKS_FIND = ['ooh, shiny!', 'look at that!', 'into the pack!', 'that one glows!'];
const BARKS_CAMP = ['zzz…', 'warm fire, good fire', 'training! sort of'];
const BARKS_BRAMBLE = ['hand me that rivet', 'scrap is just gear that hasn’t met me yet', 'hold still, Turbo', 'tink tink tink'];

/** A margin bonus shown as the Power multiplier it gives. */
function powerMult(margin: number): string {
  return `×${Math.pow(10, margin / 10).toFixed(2)}`;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function rarityVars(r: Item['rarity']): string {
  const c = RARITY_COLOR[r];
  return `--rc:${c.accent};--rbg:${c.bg};--rl:${c.label}`;
}

interface ActiveToast { item: Item; old: Item; until: number }

export class App {
  private scene: Scene;
  private toast: ActiveToast | null = null;
  private nextToastAt: number;
  private offered = new Set<number>();
  private nextBarkAt = performance.now() + 20000;
  private barkHideAt = 0;
  private moodUntil = 0;
  private mood: TurboMood = 'dig';
  private bannerHideAt = 0;
  private lastHud = 0;
  private sheet: 'pack' | 'gear' | 'den' | null = null;
  private debug = new URLSearchParams(location.search).has('debug');
  /** Finds shown in a rock or flying to the pack, not yet counted on the badge. */
  private inFlight = 0;
  /** Loose Scrap picked up since the last rock broke, shown when one does. */
  private looseAcc = new Decimal(0);
  private layer: number;
  private powerShown: number;
  private powerTarget: number;
  private powerText = '';

  constructor(private s: GameState, private onSave: () => void) {
    this.scene = new Scene($('scene') as HTMLCanvasElement, getBiome(biomeIndex(s.depth)));
    this.nextToastAt = Date.now() + 15000;
    this.layer = layerIndex(s.depth);
    this.scene.setLayer(this.layer);
    this.powerShown = this.powerTarget = partyPower(s).log10();
    this.scene.target = () => this.packPoint('canvas');
    this.scene.onBreak = (x, y, items) => this.rockBroke(x, y, items);
    this.scene.onBitArrive = () => this.bump($('pack-count'), 'tick');
    s.pack.offered.forEach((id) => this.offered.add(id));
    $('octave').innerHTML = octave();
    $('marcus').innerHTML = marcus();
    $('fire').innerHTML = campfire();
    $('bramble').innerHTML = bramble();
    $('pack-icon').innerHTML = ICON.pack;
    $('gear-icon').innerHTML = ICON.gear;
    $('den-icon').innerHTML = ICON.den;
    this.setMood('dig', true);
    $('btn-pack').onclick = () => this.openPack();
    $('btn-gear').onclick = () => this.openGear();
    $('btn-den').onclick = () => this.openDen();
    this.renderHud(true);
  }

  /** Called every animation frame while the app is visible. */
  frame(nowMs: number, dtSec: number): void {
    const s = this.s;
    const hours = Math.max(0, nowMs - s.lastTickMs) / 3.6e6;
    s.lastTickMs = nowMs;
    const live = hours < 5 / 3600; // under 5s: live play; more: we were away (catch-up, no fanfare)
    const ev = advance(s, hours, Math.random);

    const layer = layerIndex(s.depth);
    if (live) {
      for (const f of ev.finds) {
        this.scene.enqueue(f);
        this.inFlight++;
      }
      this.looseAcc = this.looseAcc.plus(ev.loose);
      if (ev.biomesEntered.includes(BRAMBLE_BIOME)) {
        this.banner('BRAMBLE JOINS THE PARTY', 'A badger with a hammer');
        this.bark('bramble', 'I’ll put that Scrap to work');
      } else if (ev.biomesEntered.length) this.showBanner(ev.biomesEntered[ev.biomesEntered.length - 1]);
      else if (layer > this.layer) this.banner(`LAYER ${layer}`, layerName(s.depth), 3000);
      for (const it of ev.delivered) {
        this.scene.burst(it.rarity);
        this.bark('bramble', `finished: ${it.name}!`);
      }
    }
    this.layer = layer;
    this.scene.setBiome(getBiome(biomeIndex(s.depth)));
    this.scene.setLayer(layer);
    this.scene.digging = !s.camped;
    const u = marginU(s);
    this.scene.pace = u;
    this.scene.hardness = u >= 0.9 ? 1 : 1 + ((0.9 - u) / 0.85) * 6;
    this.animatePower(live, dtSec);
    this.scene.frame(dtSec);

    this.updateToast(nowMs);
    this.updateBarks();
    if (this.moodUntil && performance.now() > this.moodUntil) {
      this.moodUntil = 0;
    }
    this.setMood(s.camped ? 'sleep' : this.moodUntil ? this.mood : 'dig');
    if (this.bannerHideAt && performance.now() > this.bannerHideAt) {
      $('banner').hidden = true;
      this.bannerHideAt = 0;
    }
    if (performance.now() - this.lastHud > 250) this.renderHud();
  }

  // ---- Loot effects -------------------------------------------------------

  /** The Pack button's centre, in app or canvas coordinates. */
  private packPoint(space: 'app' | 'canvas'): { x: number; y: number } {
    const b = $('btn-pack').getBoundingClientRect();
    const o = (space === 'app' ? $('app') : $('scene')).getBoundingClientRect();
    return { x: b.left + b.width / 2 - o.left, y: b.top + b.height / 2 - o.top };
  }

  private bump(el: HTMLElement, cls: string): void {
    el.classList.remove(cls);
    void el.offsetWidth; // restart the animation
    el.classList.add(cls);
  }

  private rockBroke(x: number, y: number, items: Item[]): void {
    const c = $('scene').getBoundingClientRect();
    const a = $('app').getBoundingClientRect();
    const px = c.left - a.left + x, py = c.top - a.top + y;
    const fx = $('fx');
    const label = (text: string, cls: string, style: string, dy: number, delay: number) => {
      const el = document.createElement('div');
      el.className = `fx-label ${cls}`;
      el.textContent = text;
      el.style.cssText = `${style};left:${px}px;top:${py - 28 - dy}px;animation-delay:${delay}s`;
      fx.appendChild(el);
      el.addEventListener('animationend', () => el.remove());
    };
    if (!items.length) {
      if (this.looseAcc.gte(0.1)) {
        label(`+${fmt(this.looseAcc)} Scrap`, 'scrap', '', 0, 0);
        this.looseAcc = new Decimal(0);
      }
      return;
    }
    const shown = items.slice().sort((p, q) => q.rarity - p.rarity).slice(0, 3);
    this.inFlight = Math.max(0, this.inFlight - (items.length - shown.length));
    const to = this.packPoint('app');
    shown.forEach((it, i) => {
      label(it.name, '', rarityVars(it.rarity), i * 24, i * 0.15);
      const icon = document.createElement('div');
      icon.className = 'fx-icon';
      icon.style.cssText = rarityVars(it.rarity);
      icon.innerHTML = slotIcon(it.slot, RARITY_COLOR[it.rarity].ink, 22);
      fx.appendChild(icon);
      const midX = (px + to.x) / 2 + (Math.random() - 0.5) * 60, midY = Math.min(py, to.y) - 70;
      const anim = icon.animate([
        { transform: `translate(${px}px, ${py}px) scale(0.4)`, opacity: 0 },
        { transform: `translate(${px}px, ${py - 40}px) scale(1.15)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${midX}px, ${midY}px) scale(1)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${to.x}px, ${to.y}px) scale(0.5)`, opacity: 0.7 },
      ], { duration: 1300, delay: 300 + i * 200, easing: 'ease-in', fill: 'backwards' });
      anim.onfinish = () => {
        icon.remove();
        this.inFlight = Math.max(0, this.inFlight - 1);
        this.bump($('btn-pack'), 'bump');
        this.renderHud(true);
      };
    });
    const best = shown[0].rarity;
    if (best >= 3) this.setMood('wow');
    if (best >= 2 && Math.random() < 0.5) this.bark(Math.random() < 0.5 ? 'octave' : 'marcus', BARKS_FIND[Math.floor(Math.random() * BARKS_FIND.length)]);
  }

  /** Power counts up to its new value, with a pulse when it jumps (equip, reinforce). */
  private animatePower(live: boolean, dtSec: number): void {
    const target = partyPower(this.s).log10();
    if (live && target - this.powerTarget > 0.02) this.bump($('power'), 'pulse');
    this.powerTarget = target;
    this.powerShown = live ? this.powerShown + (target - this.powerShown) * Math.min(1, dtSec * 2.5) : target;
    if (Math.abs(target - this.powerShown) < 1e-4) this.powerShown = target;
    const text = fmt(Decimal.pow(10, this.powerShown));
    if (text !== this.powerText) {
      this.powerText = text;
      $('power').textContent = text;
    }
  }

  /** The app is going to the background: any open toast quietly stays in the pack. */
  pause(): void {
    if (this.toast) this.dismissToast();
  }

  // ---- HUD ----------------------------------------------------------------

  private renderHud(_force = false): void {
    this.lastHud = performance.now();
    const s = this.s;
    const b = getBiome(biomeIndex(s.depth));
    $('depth').textContent = fmtDepth(s.depth);
    $('biome').textContent = `Biome ${b.index} · ${b.name}`;
    $('scrap').textContent = fmt(new Decimal(s.scrap));
    const inPack = new Decimal(s.pack.scrap);
    $('pack-scrap').textContent = inPack.gt(0) ? `+${fmt(inPack)} in pack` : '';
    $('depth-sub').textContent = `+${((s.depth % 1) * 100).toFixed(1)} m · ${layerName(s.depth)}`;
    const u = marginU(s);
    const pct = Math.round(Math.min(1, u) * 100);
    const fill = $('margin-fill');
    fill.style.width = `${pct}%`;
    fill.classList.toggle('low', u < 0.25);
    $('margin-pct').textContent = `${pct}%`;
    $('margin-bar').setAttribute('aria-valuenow', String(pct));
    let status: string;
    if (s.camped) status = `At camp · training ${fmtHours(s.pack.trainedH)} · open the pack to set out`;
    else if (u <= CAMP_U * 1.2) status = 'Nearly at the wall…';
    else status = `Digging · ${digSpeed(s) < 10 ? digSpeed(s).toFixed(1) : Math.round(digSpeed(s))} depth/h · camp in ~${fmtHours(hoursToCamp(s))}`;
    $('status').textContent = status;
    const n = Math.max(0, packCount(s) - this.inFlight);
    $('pack-count').textContent = n > 999 ? fmt(n) : String(n);
    $('btn-pack').classList.toggle('full', n > 0 && (s.camped || pendingUpgrades(s).length > 0));
    $('turbo').parentElement!.classList.toggle('camped', s.camped);
    $('fire').hidden = !s.camped;
    $('bramble').hidden = !brambleJoined(s);
  }

  private setMood(m: TurboMood, force = false): void {
    if (m === 'wow' || m === 'happy') this.moodUntil = performance.now() + 2500;
    if (!force && m === this.mood && $('turbo').dataset.mood === m) return;
    this.mood = m;
    const el = $('turbo');
    el.dataset.mood = m;
    el.innerHTML = turbo(m, RARITY_COLOR[this.s.equipped.drill.rarity].accent);
    el.classList.toggle('digging', m !== 'sleep');
  }

  private showBanner(k: number): void {
    this.banner(`NEW BIOME ${k}`, getBiome(k).name);
  }

  private banner(small: string, big: string, ms = 4500): void {
    const el = $('banner');
    el.innerHTML = `<small>${esc(small)}</small><b>${esc(big)}</b>`;
    el.hidden = false;
    this.bannerHideAt = performance.now() + ms;
  }

  /** Tell the player what Bramble just did with the Scrap. */
  private reportWorkshop(r: WorkshopReport): void {
    const levels = r.reinforced.reduce((a, x) => a + x.to - x.from, 0);
    if (levels) this.banner('BRAMBLE REINFORCED', `${levels} level${levels > 1 ? 's' : ''} · Power ${powerMult(reinforceMargin(this.s))}`);
    else if (r.started) this.bark('bramble', 'starting a Commission!');
  }

  private bark(who: 'octave' | 'marcus' | 'turbo' | 'bramble', text: string): void {
    const el = $('bark');
    const sprite = $(who);
    const stage = sprite.parentElement!.getBoundingClientRect();
    const r = sprite.getBoundingClientRect();
    el.textContent = text;
    el.style.left = `${Math.min(stage.width - 90, Math.max(90, r.left - stage.left + r.width / 2))}px`;
    el.style.top = `${r.top - stage.top - 34}px`;
    el.hidden = false;
    this.barkHideAt = performance.now() + 2800;
  }

  private updateBarks(): void {
    const now = performance.now();
    if (this.barkHideAt && now > this.barkHideAt) {
      $('bark').hidden = true;
      this.barkHideAt = 0;
    }
    if (now > this.nextBarkAt && !this.toast) {
      this.nextBarkAt = now + 45000 + Math.random() * 75000;
      if (brambleJoined(this.s) && Math.random() < 0.25) this.bark('bramble', BARKS_BRAMBLE[Math.floor(Math.random() * BARKS_BRAMBLE.length)]);
      else if (this.s.camped) this.bark(Math.random() < 0.5 ? 'octave' : 'marcus', BARKS_CAMP[Math.floor(Math.random() * BARKS_CAMP.length)]);
      else {
        const [who, line] = BARKS_DIG[Math.floor(Math.random() * BARKS_DIG.length)];
        this.bark(who, line);
      }
    }
  }

  // ---- Toasts: "Found this. Equip?" -----------------------------------------

  private toastGapMs(): number {
    const g = -Math.log(1 - Math.random()) * TOAST_GAP_MEAN_MIN;
    return Math.min(TOAST_GAP_MAX_MIN, Math.max(TOAST_GAP_MIN_MIN, g)) * 60000;
  }

  private updateToast(nowMs: number): void {
    if (this.toast) {
      if (nowMs > this.toast.until) this.dismissToast();
      return;
    }
    if (this.sheet || this.s.camped || nowMs < this.nextToastAt) return;
    const up = pendingUpgrades(this.s).find((u) => !this.offered.has(u.item.id));
    if (!up) return;
    this.offered.add(up.item.id);
    this.s.pack.offered.push(up.item.id);
    this.toast = { item: up.item, old: up.old, until: nowMs + TOAST_SECONDS * 1000 };
    this.renderToast();
  }

  private renderToast(): void {
    const t = this.toast!;
    const c = RARITY_COLOR[t.item.rarity];
    const left = Math.max(0, (t.until - Date.now()) / 1000);
    const el = $('toast');
    el.innerHTML = `
      <div class="toast-card" style="${rarityVars(t.item.rarity)}">
        <div class="toast-head">
          <div class="tile">${slotIcon(t.item.slot, c.ink, 30)}</div>
          <div class="row-main">
            <span class="kicker">${RARITIES[t.item.rarity].toUpperCase()} · FOUND THIS</span>
            <span class="toast-name">${esc(t.item.name)}</span>
          </div>
        </div>
        <div class="compare"><span>${SLOT_LABEL[t.item.slot]}</span><span>${fmt(itemPower(t.old))}</span><span>→</span><b>${fmt(itemPower(t.item))}</b><span class="gain">${fmtPct(powerGain(t.item, t.old))}</span></div>
        <div class="actions">
          <button class="btn wide" id="toast-pack">Pack it</button>
          <button class="btn primary wide" id="toast-equip" style="flex:2">Equip</button>
        </div>
        <div class="timer"><div style="animation-duration:${left}s"></div></div>
      </div>`;
    el.hidden = false;
    $('toast-equip').onclick = () => this.equipToast();
    $('toast-pack').onclick = () => this.dismissToast();
  }

  private equipToast(): void {
    if (!this.toast) return;
    const report = equipFromPack(this.s, this.toast.item);
    this.closeToast();
    this.setMood('happy');
    this.reportWorkshop(report);
    this.renderHud(true);
    this.onSave();
  }

  private dismissToast(): void {
    this.closeToast();
  }

  private closeToast(): void {
    this.toast = null;
    $('toast').hidden = true;
    this.nextToastAt = Date.now() + this.toastGapMs();
  }

  // ---- Sheets -------------------------------------------------------------

  private openSheet(kind: 'pack' | 'gear' | 'den', html: string): void {
    if (this.toast) this.dismissToast();
    this.sheet = kind;
    const el = $('sheet');
    el.innerHTML = html;
    el.hidden = false;
    el.querySelectorAll<HTMLElement>('[data-close]').forEach((b) => (b.onclick = () => this.closeSheet()));
  }

  private closeSheet(): void {
    this.sheet = null;
    $('sheet').hidden = true;
    this.renderHud(true);
  }

  private head(title: string, sub: string): string {
    return `<div class="sheet-head"><div><h2>${title}</h2><div class="sheet-sub">${sub}</div></div>
      <button class="icon-btn" data-close aria-label="Close">${ICON.close}</button></div>`;
  }

  private openPack(): void {
    const s = this.s;
    const h = previewHaul(s);
    if (h.finds === 0) {
      this.openSheet('pack', `${this.head('The pack', 'Empty for now')}
        <div class="sheet-body"><div class="card"><span>The party just set out. Finds collect here while they dig.</span>
        <span class="dim">Open it after a while (or tomorrow) to see the haul.</span></div></div>
        <div class="sheet-foot"><button class="btn primary" data-close>Back to digging</button></div>`);
      return;
    }
    let i = 0;
    const delay = () => `style="animation-delay:${(i++ * 0.12).toFixed(2)}s"`;
    const ups = h.upgrades.map((u) => {
      const c = RARITY_COLOR[u.item.rarity];
      return `<div class="row anim-in" ${delay().replace('style="', `style="${rarityVars(u.item.rarity)};`)}>
        <div class="tile">${slotIcon(u.item.slot, c.ink)}</div>
        <div class="row-main"><span class="row-title">${esc(u.item.name)}</span><span class="row-sub">${RARITIES[u.item.rarity]} · ${SLOT_LABEL[u.item.slot]}</span></div>
        <span class="gain">${fmtPct(u.gain)}</span></div>`;
    }).join('');
    const rares = h.notable.slice(0, 12).map((it) => {
      const c = RARITY_COLOR[it.rarity];
      return `<div class="find anim-in" ${delay().replace('style="', `style="${rarityVars(it.rarity)};`)}>${slotIcon(it.slot, c.ink, 26)}<span>${esc(it.name)}</span></div>`;
    }).join('');
    const joined = h.biomes.includes(BRAMBLE_BIOME) ? `<span>Bramble the badger joined at ${esc(getBiome(BRAMBLE_BIOME).name)}. She spends Scrap for you.</span>` : '';
    const biomes = h.biomes.length ? `<span>New biome${h.biomes.length > 1 ? 's' : ''}: ${h.biomes.map((k) => esc(getBiome(k).name)).join(', ')}</span>` : '';
    const training = h.trainedH > 0.01 ? `<span class="dim">Training while camped: ${fmtHours(h.trainedH)}</span>` : '';
    const sub = `${fmtHours(h.hours)} since you last opened it · depth ${fmtDepth(h.depthFrom)} → ${fmtDepth(h.depthTo)} · ${h.finds.toLocaleString('en-US')} finds`;
    this.openSheet('pack', `${this.head('The haul', sub)}
      <div class="sheet-body">
        ${h.upgrades.length ? `<span class="section" style="color:var(--good)">UPGRADES · ${h.upgrades.length}</span>${ups}` : ''}
        ${h.delivered.length ? `<div class="card anim-in" ${delay()}><span>Bramble delivered <b>${h.delivered.map(esc).join(', ')}</b></span></div>` : ''}
        ${h.notable.length ? `<span class="section" style="color:${RARITY_COLOR[3].label}">RARE FINDS · ${h.notable.length}</span><div class="grid3">${rares}</div>` : ''}
        <span class="section" style="color:var(--muted)">EVERYTHING ELSE</span>
        <div class="card anim-in" ${delay()}>
          <span>${h.salvaged.toLocaleString('en-US')} finds salvaged → <b>+${fmt(h.scrap)} Scrap</b></span>
          <span class="dim">Scrap is kept for later: you’ll have ${fmt(new Decimal(s.scrap).plus(h.scrap))} in total (shown under Power).</span>
          ${h.essence ? `<span>Rare salvage → <b>+${h.essence} Essence</b> <span class="dim">for Bramble’s Commissions</span></span>` : ''}
          ${biomes}${joined}${training}
        </div>
      </div>
      <div class="sheet-foot"><button class="btn primary" id="equip-all">${h.upgrades.length ? `Equip ${h.upgrades.length} upgrade${h.upgrades.length > 1 ? 's' : ''}` : 'Back to digging'}</button></div>`);
    $('equip-all').onclick = () => {
      const report = applyHaul(s, h, Date.now());
      this.scene.clearQueue();
      this.inFlight = 0;
      this.looseAcc = new Decimal(0);
      this.offered.clear();
      this.nextToastAt = Date.now() + this.toastGapMs();
      this.onSave();
      this.closeSheet();
      this.setMood(h.upgrades.length ? 'happy' : 'dig', true);
      this.reportWorkshop(report);
    };
  }

  private openGear(): void {
    const s = this.s;
    const rows = SLOTS.map((slot) => {
      const it = s.equipped[slot];
      const c = RARITY_COLOR[it.rarity];
      const lvl = s.workshop.levels[slot];
      return `<div class="row" style="${rarityVars(it.rarity)}"><div class="tile">${slotIcon(slot, c.ink)}</div>
        <div class="row-main"><span class="row-title">${esc(it.name)}${lvl ? `<span class="lvl">+${lvl}</span>` : ''}</span>
        <span class="row-sub">${RARITIES[it.rarity]} · ${SLOT_LABEL[slot]} · found at depth ${fmtDepth(it.foundDepth)}</span></div>
        <b>${fmt(itemPower(it))}</b></div>`;
    }).join('');
    this.openSheet('gear', `${this.head('Turbo’s gear', `Party power ${fmt(partyPower(s))}`)}
      <div class="sheet-body">${rows}
        ${brambleJoined(s) ? `<div class="card"><span class="dim">+N is Bramble’s Reinforce level. It belongs to the slot, so it stays when you swap gear.</span></div>` : ''}
        <div class="card"><span class="dim">Gear equips itself when you open the pack, or when you tap Equip on a find. Older gear falls behind as the party digs deeper, so the margin shrinks.</span></div>
      </div>`);
  }

  /** The Den's "Bramble's bench" section. */
  private bench(): string {
    const s = this.s;
    if (!brambleJoined(s)) return '';
    const w = s.workshop;
    const next = SLOTS.reduce((a, b) => (w.levels[b] < w.levels[a] ? b : a));
    const cost = reinforceCost(w.levels[next]);
    const commission = w.commissionH !== null
      ? `<span>Commission: <b>${fmtHours(w.commissionH)}</b> left <span class="dim">(Epic or better, for the weakest slot)</span></span>
         <div class="progress"><div style="width:${Math.round((1 - w.commissionH / COMMISSION_HOURS) * 100)}%"></div></div>`
      : `<span>Commission: <span class="dim">needs ${COMMISSION_COST} Essence (have ${w.essence}). Essence comes from salvaging Epic+ finds.</span></span>`;
    const log = w.log.length ? `<span class="dim">${w.log.slice(0, 5).map(esc).join('<br>')}</span>` : '';
    return `<span class="section" style="color:var(--muted)">BRAMBLE’S BENCH</span>
      <div class="card">
        <span>Reinforce: ${SLOTS.map((k) => `${SLOT_LABEL[k]} <b>+${w.levels[k]}</b>`).join(' · ')}</span>
        <span>Power from Reinforce: <b>${powerMult(reinforceMargin(s))}</b></span>
        <span class="dim">Next: ${SLOT_LABEL[next]} +${w.levels[next] + 1} for ${fmt(cost)} Scrap. Bramble spends it on her own.</span>
        <span>Essence: <b>${w.essence}</b></span>
        ${commission}
        ${log}
      </div>`;
  }

  private openDen(): void {
    const s = this.s;
    const debug = this.debug ? `<span class="section" style="color:var(--muted)">DEBUG: SKIP TIME (as if the app was closed)</span>
      <div class="btn-row">${[1, 8, 20, 72].map((h) => `<button class="btn" data-skip="${h}">+${h}h</button>`).join('')}</div>` : '';
    this.openSheet('den', `${this.head('The den', `${fmtDepth(s.depth)} deep · ${s.totalFinds.toLocaleString('en-US')} finds so far`)}
      <div class="sheet-body">
        <span class="section" style="color:var(--muted)">PARTY</span>
        <div class="party">
          <div class="member"><div class="pic">${turbo('happy')}</div><b>Turbo</b><span>Hero. Leads the dig.</span></div>
          <div class="member"><div class="pic">${octave()}</div><b>Octave</b><span>Scout: +15% finds</span></div>
          <div class="member"><div class="pic">${marcus()}</div><b>Marcus</b><span>Lucky: ×1.2 Rare+</span></div>
          ${brambleJoined(s) ? `<div class="member"><div class="pic">${bramble()}</div><b>Bramble</b><span>Smith: spends Scrap</span></div>` : ''}
        </div>
        ${this.bench()}
        <span class="section" style="color:var(--muted)">JOURNAL</span>
        <div class="card">
          <span>Scrap: <b>${fmt(new Decimal(s.scrap))}</b>${brambleJoined(s) ? '' : ` <span class="dim">(someone in Biome ${BRAMBLE_BIOME} will want this)</span>`}</span>
          <span>Training: <b>${fmtHours(s.trainedH)}</b></span>
        </div>
        <span class="section" style="color:var(--muted)">SETTINGS</span>
        <div class="card toggle"><label for="keep-awake">Keep the screen on while watching</label><input type="checkbox" id="keep-awake" ${s.settings.keepAwake ? 'checked' : ''}></div>
        <div class="card"><span>Backup</span>
          <div class="btn-row"><button class="btn" id="export">Copy save code</button><button class="btn" id="import">Load save code</button></div>
          <textarea id="code" placeholder="Paste a save code here to load it" aria-label="Save code"></textarea>
        </div>
        ${debug}
        <div class="card"><span class="dim">Fonts: Fredoka, Nunito (SIL OFL). Numbers: break_infinity.js (MIT). Art: Turbo, Octave and Marcus are yours.</span></div>
      </div>`);
    $<HTMLInputElement>('keep-awake').onchange = (e) => {
      s.settings.keepAwake = (e.target as HTMLInputElement).checked;
      this.onSave();
      document.dispatchEvent(new Event('burrow:wakelock'));
    };
    $('export').onclick = async () => {
      const code = exportCode(s);
      $<HTMLTextAreaElement>('code').value = code;
      try { await navigator.clipboard.writeText(code); $('export').textContent = 'Copied!'; } catch { $('export').textContent = 'Select & copy below'; }
    };
    $('import').onclick = () => {
      try {
        const next = importCode($<HTMLTextAreaElement>('code').value, Date.now());
        Object.assign(s, next);
        s.lastTickMs = Date.now();
        this.onSave();
        location.reload();
      } catch {
        $('import').textContent = 'That code didn’t work';
      }
    };
    document.querySelectorAll<HTMLElement>('[data-skip]').forEach((b) => (b.onclick = () => {
      s.lastTickMs -= Number(b.dataset.skip) * 3.6e6;
      this.nextToastAt = 0; // debug: offer a toast straight away
      this.closeSheet();
    }));
  }
}

