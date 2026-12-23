import { Sound } from "./audio";
import { levelConfig, type LevelConfig, type Palette, type RGB } from "./levels";

export interface Vec {
  x: number;
  y: number;
}

export type Phase = "title" | "playing" | "paused" | "dying" | "over";

export interface Snapshot {
  phase: Phase;
  score: number;
  best: number;
  isRecord: boolean;
  level: number;
  levelName: string;
  note: string;
  banner: boolean;
  eaten: number;
  quota: number;
  hearts: number;
  chain: number;
  multiplier: number;
  chainKey: number;
  muted: boolean;
  leapReady: boolean;
}

export interface Fish {
  spine: Vec[];
  heading: number;
  speed: number;
  swim: number;
  spacing: number;
}

export interface Koi extends Fish {
  /** Seconds into the current leap, or -1 when swimming. */
  leapT: number;
  cooldown: number;
  safe: number;
  hidden: boolean;
}

export interface Blossom {
  x: number;
  y: number;
  rot: number;
  spin: number;
  vx: number;
  vy: number;
  age: number;
}

export interface Pad {
  x: number;
  y: number;
  r: number;
  rot: number;
  vx: number;
  vy: number;
  flower: boolean;
  /** 1 = afloat, 0 = fully sunk. */
  up: number;
  sunk: number;
}

export interface Heron {
  base: Vec;
  target: Vec;
  head: Vec;
  rest: Vec;
  phase: "aim" | "lock" | "strike" | "hold" | "back";
  t: number;
  dur: number;
  bend: number;
}

export interface Hook {
  x: number;
  y: number;
  baseY: number;
  vx: number;
  t: number;
}

export interface Pike extends Fish {
  life: number;
  hunting: boolean;
}

export interface Dragonfly {
  x: number;
  y: number;
  tx: number;
  ty: number;
  angle: number;
  wait: number;
  life: number;
}

export interface Ripple {
  x: number;
  y: number;
  t: number;
  dur: number;
  size: number;
}

export interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  dur: number;
  size: number;
  petal: boolean;
}

export interface Popup {
  x: number;
  y: number;
  t: number;
  text: string;
  strong: boolean;
}

export const LEAP_TIME = 0.64;
export const COMBO_TIME = 2.8;
const LEAP_COOLDOWN = 0.55;
const AREA = 700_000;
const BEST_KEY = "mind-the-heron-best";
export const STRIKE_RADIUS = 36;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

function turnToward(from: number, to: number, max: number) {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + clamp(d, -max, max);
}

function makeSpine(x: number, y: number, heading: number, n: number, spacing: number): Vec[] {
  return Array.from({ length: n }, (_, i) => ({
    x: x - Math.cos(heading) * spacing * i,
    y: y - Math.sin(heading) * spacing * i,
  }));
}

function advance(f: Fish, dt: number) {
  const head = f.spine[0];
  head.x += Math.cos(f.heading) * f.speed * dt;
  head.y += Math.sin(f.heading) * f.speed * dt;
  f.swim += dt * (4 + f.speed * 0.045);
}

function follow(f: Fish) {
  for (let i = 1; i < f.spine.length; i++) {
    const a = f.spine[i - 1];
    const b = f.spine[i];
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    b.x = a.x + ((b.x - a.x) / d) * f.spacing;
    b.y = a.y + ((b.y - a.y) / d) * f.spacing;
  }
}

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

export class Engine {
  width = 1000;
  height = 700;
  scale = 1;
  time = 0;
  /** True when the on-screen Leap button is showing. */
  touch = false;
  shake = 0;
  flash = 0;

  koi!: Koi;
  blossoms: Blossom[] = [];
  pads: Pad[] = [];
  herons: Heron[] = [];
  hooks: Hook[] = [];
  pikes: Pike[] = [];
  flies: Dragonfly[] = [];
  ripples: Ripple[] = [];
  drops: Drop[] = [];
  popups: Popup[] = [];

  cfg: LevelConfig = levelConfig(1);
  palette: Palette = structuredClone(this.cfg.palette);
  dark = 0;
  sound = new Sound();

  /** Unit-ish vectors from keyboard and touch. */
  private keys: Vec = { x: 0, y: 0 };
  private stick: Vec | null = null;
  /** World-space point to swim to while the mouse is held. */
  private cursor: Vec | null = null;

  private phase: Phase = "title";
  private score = 0;
  private best = readBest();
  private isRecord = false;
  private level = 1;
  private eaten = 0;
  private hearts = 3;
  private chain = 0;
  private chainKey = 0;
  private chainT = 0;
  private bannerT = 0;
  private dyingT = 0;
  private heronT = 3;
  private hookT = 0;
  private pikeT = 0;
  private flyT = 4;
  private rainT = 0;

  private listeners = new Set<() => void>();
  private snap!: Snapshot;

  constructor() {
    this.reset();
    this.emit();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getSnapshot = () => this.snap;

  private get multiplier() {
    return Math.min(5, 1 + Math.floor(this.chain / 3));
  }

  private emit() {
    this.snap = {
      phase: this.phase,
      score: this.score,
      best: this.best,
      isRecord: this.isRecord,
      level: this.level,
      levelName: this.cfg.name,
      note: this.cfg.note,
      banner: this.bannerT > 0 && this.phase !== "title",
      eaten: this.eaten,
      quota: this.cfg.quota,
      hearts: this.hearts,
      chain: this.chain,
      multiplier: this.multiplier,
      chainKey: this.chainKey,
      muted: this.sound.muted,
      leapReady: this.koi.leapT < 0 && this.koi.cooldown <= 0,
    };
    this.listeners.forEach((l) => l());
  }

  /** Top of the playable water, just below the HUD. */
  private get top() {
    return 104 / this.scale;
  }

  resize(cssW: number, cssH: number) {
    const s = Math.sqrt((cssW * cssH) / AREA) || 1;
    const w = cssW / s;
    const h = cssH / s;
    const kx = w / this.width;
    const ky = h / this.height;
    for (const p of [...this.pads, ...this.blossoms]) {
      p.x *= kx;
      p.y *= ky;
    }
    const head = this.koi.spine[0];
    const dx = head.x * kx - head.x;
    const dy = head.y * ky - head.y;
    for (const p of this.koi.spine) {
      p.x += dx;
      p.y += dy;
    }
    this.herons = [];
    this.scale = s;
    this.width = w;
    this.height = h;
  }

  // ---------------------------------------------------------------- controls

  setKeys(x: number, y: number) {
    this.keys = { x, y };
  }

  setStick(v: Vec | null) {
    this.stick = v;
  }

  setCursor(cssX: number, cssY: number) {
    this.cursor = { x: cssX / this.scale, y: cssY / this.scale };
  }

  clearPointer() {
    this.cursor = null;
    this.stick = null;
  }

  leap() {
    if (this.phase !== "playing") return;
    const k = this.koi;
    if (k.leapT >= 0 || k.cooldown > 0) return;
    k.leapT = 0;
    this.splash(k.spine[0], 7);
    this.sound.leap();
    this.emit();
  }

  start() {
    this.sound.unlock();
    this.phase = "playing";
    this.score = 0;
    this.hearts = 3;
    this.isRecord = false;
    this.chain = 0;
    this.level = 1;
    this.reset();
    this.beginLevel(1);
  }

  togglePause() {
    if (this.phase === "playing") this.phase = "paused";
    else if (this.phase === "paused") this.phase = "playing";
    else return;
    this.clearPointer();
    this.emit();
  }

  pause() {
    if (this.phase === "playing") this.togglePause();
  }

  toggleMute() {
    this.sound.setMuted(!this.sound.muted);
    this.emit();
  }

  // ------------------------------------------------------------------- setup

  private reset() {
    this.cfg = levelConfig(1);
    this.koi = {
      spine: makeSpine(this.width / 2, this.height * 0.55, -0.4, 16, 6),
      heading: -0.4,
      speed: 80,
      swim: 0,
      spacing: 6,
      leapT: -1,
      cooldown: 0,
      safe: 0,
      hidden: false,
    };
    this.blossoms = [];
    this.pads = [];
    this.herons = [];
    this.hooks = [];
    this.pikes = [];
    this.flies = [];
    this.popups = [];
    this.eaten = 0;
    this.heronT = 3;
    this.fillPads();
  }

  /** Jump straight to a level; used by normal progression and by tests. */
  beginLevel(n: number) {
    this.level = n;
    this.cfg = levelConfig(n);
    this.eaten = 0;
    this.bannerT = n === 1 ? 2.6 : 3;
    this.heronT = this.bannerT + 0.6;
    this.hookT = this.bannerT;
    this.pikeT = this.bannerT + 1;
    this.flyT = this.bannerT + 2;
    this.koi.safe = Math.max(this.koi.safe, this.bannerT);
    this.hooks = [];
    this.pikes = [];
    for (const h of this.herons) this.retract(h);
    this.fillPads();
    this.sound.level();
    this.emit();
  }

  private fillPads() {
    this.pads.length = Math.min(this.pads.length, this.cfg.pads);
    while (this.pads.length < this.cfg.pads) this.pads.push(this.placePad());
  }

  private placePad(): Pad {
    let best: Vec = { x: 0, y: 0 };
    let bestGap = -Infinity;
    for (let i = 0; i < 14; i++) {
      const c = { x: rand(70, this.width - 70), y: rand(this.top + 40, this.height - 80) };
      const gap = Math.min(dist(c, this.koi.spine[0]), ...this.pads.map((p) => dist(c, p) - 20));
      if (gap > bestGap) {
        best = c;
        bestGap = gap;
      }
    }
    return {
      ...best,
      r: rand(50, 72),
      rot: rand(0, 6.28),
      vx: rand(-7, 7),
      vy: rand(-5, 5),
      flower: Math.random() < 0.5,
      up: 0,
      sunk: 0,
    };
  }

  private placeBlossom() {
    const head = this.koi.spine[0];
    let p: Vec = { x: 0, y: 0 };
    for (let i = 0; i < 12; i++) {
      p = { x: rand(50, this.width - 50), y: rand(this.top + 14, this.height - 55) };
      const clear =
        dist(p, head) > 130 &&
        this.blossoms.every((b) => dist(b, p) > 90) &&
        this.pads.every((q) => dist(q, p) > q.r + 14);
      if (clear) break;
    }
    this.blossoms.push({ ...p, rot: rand(0, 6), spin: rand(-0.5, 0.5), vx: rand(-9, 9), vy: rand(-6, 6), age: 0 });
  }

  // ------------------------------------------------------------------ update

  update(dt: number) {
    if (this.phase === "paused") return;
    this.time += dt;
    this.easePalette(dt);
    this.updateParticles(dt);

    if (this.phase === "playing") {
      if (this.bannerT > 0) {
        this.bannerT -= dt;
        if (this.bannerT <= 0) this.emit();
      }
      if (this.chain > 0) {
        this.chainT -= dt;
        if (this.chainT <= 0) {
          this.chain = 0;
          this.emit();
        }
      }
    }
    if (this.phase === "dying") {
      this.dyingT -= dt;
      if (this.dyingT <= 0) {
        this.phase = "over";
        this.emit();
      }
    }

    this.updateKoi(dt);
    this.updatePads(dt);
    this.updateBlossoms(dt);
    this.updateHerons(dt);
    if (this.phase !== "title") {
      this.updateHooks(dt);
      this.updatePikes(dt);
      this.updateFlies(dt);
    }
  }

  private easePalette(dt: number) {
    const k = 1 - Math.exp(-dt * 1.4);
    for (const key of ["far", "mid", "near", "line", "pad"] as const) {
      const from = this.palette[key];
      const to = this.cfg.palette[key];
      this.palette[key] = from.map((v, i) => v + (to[i] - v) * k) as RGB;
    }
    this.dark += ((this.cfg.night ? 1 : 0) - this.dark) * k;
  }

  private steer(): Vec | null {
    const head = this.koi.spine[0];
    if (this.phase === "title" || this.phase === "over") {
      const goal = this.blossoms.reduce<Blossom | null>(
        (a, b) => (!a || dist(b, head) < dist(a, head) ? b : a),
        null,
      );
      return goal ? { x: (goal.x - head.x) * 0.004, y: (goal.y - head.y) * 0.004 } : null;
    }
    if (this.phase !== "playing") return null;
    if (this.keys.x || this.keys.y) {
      const l = Math.hypot(this.keys.x, this.keys.y);
      return { x: this.keys.x / l, y: this.keys.y / l };
    }
    if (this.stick) return this.stick;
    if (this.cursor) {
      const d = dist(this.cursor, head);
      if (d < 14) return null;
      const m = Math.min(1, d / 70);
      return { x: ((this.cursor.x - head.x) / d) * m, y: ((this.cursor.y - head.y) / d) * m };
    }
    return null;
  }

  private updateKoi(dt: number) {
    const k = this.koi;
    k.safe = Math.max(0, k.safe - dt);
    if (k.cooldown > 0) {
      k.cooldown -= dt;
      if (k.cooldown <= 0) this.emit();
    }
    const v = this.steer();
    const airborne = k.leapT >= 0;
    let want = this.phase === "dying" ? 18 : 66;
    if (v) {
      const m = Math.min(1, Math.hypot(v.x, v.y));
      if (m > 0.08) {
        k.heading = turnToward(k.heading, Math.atan2(v.y, v.x), (airborne ? 2.4 : 6.4) * dt);
        want = 66 + (this.phase === "playing" ? 164 : 60) * m;
      }
    }
    if (airborne) want = 330;
    k.speed += (want - k.speed) * (1 - Math.exp(-dt * (airborne ? 14 : 6)));

    const grow = this.cfg.growth;
    k.spacing += (6 * grow - k.spacing) * Math.min(1, dt * 2);
    advance(k, dt);
    const head = k.spine[0];
    const cx = clamp(head.x, 22, this.width - 22);
    const cy = clamp(head.y, this.top, this.height - 22);
    if ((cx !== head.x || cy !== head.y) && !v) {
      k.heading = turnToward(k.heading, Math.atan2(this.height / 2 - cy, this.width / 2 - cx), 4 * dt);
    }
    head.x = cx;
    head.y = cy;
    follow(k);

    if (airborne) {
      k.leapT += dt;
      if (k.leapT >= LEAP_TIME) {
        k.leapT = -1;
        k.cooldown = LEAP_COOLDOWN;
        this.splash(head, 14);
        this.sound.splash();
        this.emit();
      }
    } else if (Math.random() < dt * (k.speed / 60)) {
      this.ripples.push({ ...k.spine[12], t: 0, dur: 1.1, size: 22 });
    }
    k.hidden = k.leapT < 0 && this.pads.some((p) => p.up > 0.7 && dist(p, k.spine[3]) < p.r * 0.95);
  }

  private updatePads(dt: number) {
    for (let i = 0; i < this.pads.length; i++) {
      const p = this.pads[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += dt * 0.03;
      if (p.x < p.r * 0.7 || p.x > this.width - p.r * 0.7) p.vx = Math.abs(p.vx) * (p.x < this.width / 2 ? 1 : -1);
      if (p.y < this.top + 30 || p.y > this.height - p.r * 0.7) p.vy = Math.abs(p.vy) * (p.y < this.height / 2 ? 1 : -1);
      if (p.sunk > 0) {
        p.up = Math.max(0, p.up - dt * 2.6);
        p.sunk -= dt;
        if (p.sunk <= 0) {
          this.pads.splice(i, 1);
          this.pads.splice(i, 0, this.placePad());
        }
      } else p.up = Math.min(1, p.up + dt * 1.8);
    }
  }

  private updateBlossoms(dt: number) {
    const want = Math.min(8, 5 + Math.floor(this.level / 3));
    if (this.blossoms.length < want && Math.random() < dt * 3.5) this.placeBlossom();
    const k = this.koi;
    const reach = 25 * Math.sqrt(this.cfg.growth);
    for (let i = this.blossoms.length - 1; i >= 0; i--) {
      const b = this.blossoms[i];
      b.age += dt;
      b.rot += b.spin * dt;
      b.x = clamp(b.x + b.vx * dt, 30, this.width - 30);
      b.y = clamp(b.y + b.vy * dt, this.top + 6, this.height - 30);
      // Pads nudge blossoms aside so food is never hidden underneath.
      const leapButton = { x: this.width, y: this.height, r: 132 / this.scale, up: 1 };
      for (const p of this.touch ? [...this.pads, leapButton] : this.pads) {
        const d = dist(b, p) || 1;
        const gap = p.r * p.up + 13;
        if (d < gap) {
          b.x += ((b.x - p.x) / d) * (gap - d);
          b.y += ((b.y - p.y) / d) * (gap - d);
        }
      }
      if (k.leapT < 0 && this.phase !== "dying" && dist(b, k.spine[0]) < reach) {
        this.blossoms.splice(i, 1);
        this.eat(b);
      }
    }
  }

  private bumpChain() {
    this.chain++;
    this.chainT = COMBO_TIME;
    this.chainKey++;
  }

  private addScore(points: number, at: Vec, label = "", strong = false) {
    this.score += points;
    if (this.score > this.best) {
      this.best = this.score;
      this.isRecord = true;
    }
    this.popups.push({ x: at.x, y: at.y - 18, t: 0, text: `${label}+${points}`, strong });
  }

  private eat(at: Vec) {
    this.ripples.push({ ...at, t: 0, dur: 0.8, size: 38 });
    this.petals(at, 5);
    if (this.phase !== "playing") return;
    this.bumpChain();
    this.sound.pluck(this.chain - 1);
    this.addScore(10 * this.multiplier, at);
    this.eaten++;
    if (this.eaten >= this.cfg.quota) {
      this.addScore(100 * this.level, { x: this.koi.spine[0].x, y: this.koi.spine[0].y - 30 }, "Level clear ", true);
      this.hearts = Math.min(3, this.hearts + 1);
      this.beginLevel(this.level + 1);
    } else this.emit();
  }

  // ------------------------------------------------------------------ heron

  private spawnHeron() {
    const head = this.koi.spine[0];
    const W = this.width;
    const H = this.height;
    const target =
      this.phase === "playing"
        ? { ...head }
        : { x: rand(W * 0.3, W * 0.8), y: rand(H * 0.3, H * 0.8) };
    const sides = [
      { d: target.x, base: { x: -90, y: target.y - rand(30, 150) } },
      { d: W - target.x, base: { x: W + 90, y: target.y - rand(30, 150) } },
      { d: target.y + 40, base: { x: target.x + rand(-160, 160), y: -90 } },
    ].filter((s) => this.herons.every((h) => dist(h.base, s.base) > 140));
    if (!sides.length) return;
    const base = sides.sort((a, b) => a.d - b.d)[0].base;
    const l = dist(base, target) || 1;
    const rest = { x: base.x + ((target.x - base.x) / l) * 168, y: base.y + ((target.y - base.y) / l) * 168 };
    this.herons.push({
      base,
      target,
      rest,
      head: { ...base },
      phase: "aim",
      t: 0,
      dur: this.cfg.aimTime,
      bend: Math.random() < 0.5 ? 1 : -1,
    });
  }

  private retract(h: Heron) {
    if (h.phase === "back") return;
    h.phase = "back";
    h.t = 0;
    h.dur = 0.55;
  }

  private updateHerons(dt: number) {
    const k = this.koi;
    if (this.phase === "playing" || this.phase === "title") {
      this.heronT -= dt;
      if (this.heronT <= 0) {
        if (this.herons.length < this.cfg.maxHerons) this.spawnHeron();
        this.heronT = this.cfg.heronEvery * rand(0.75, 1.2);
      }
    }
    for (let i = this.herons.length - 1; i >= 0; i--) {
      const h = this.herons[i];
      h.t += dt;
      const p = Math.min(1, h.t / h.dur);
      const toward = (goal: Vec, rate: number) => {
        const e = 1 - Math.exp(-dt * rate);
        h.head.x += (goal.x - h.head.x) * e;
        h.head.y += (goal.y - h.head.y) * e;
      };
      if (h.phase === "aim") {
        toward(h.rest, 7);
        if (this.phase === "playing" && !k.hidden) {
          const ahead = k.speed * (this.cfg.lockTime + 0.1) * this.cfg.lead;
          const goal = {
            x: clamp(k.spine[2].x + Math.cos(k.heading) * ahead, 20, this.width - 20),
            y: clamp(k.spine[2].y + Math.sin(k.heading) * ahead, 40, this.height - 20),
          };
          const e = 1 - Math.exp(-dt * 9);
          h.target.x += (goal.x - h.target.x) * e;
          h.target.y += (goal.y - h.target.y) * e;
        }
        if (p >= 1) {
          h.phase = "lock";
          h.t = 0;
          h.dur = this.cfg.lockTime;
          if (this.phase === "playing") this.sound.lock();
        }
      } else if (h.phase === "lock") {
        // Coil back before the strike.
        toward({ x: h.rest.x + (h.base.x - h.rest.x) * 0.3, y: h.rest.y + (h.base.y - h.rest.y) * 0.3 }, 6);
        if (p >= 1) {
          h.phase = "strike";
          h.t = 0;
          h.dur = 0.1;
          h.rest = { ...h.head };
        }
      } else if (h.phase === "strike") {
        const a = Math.atan2(h.target.y - h.base.y, h.target.x - h.base.x);
        const end = { x: h.target.x - Math.cos(a) * 58, y: h.target.y - Math.sin(a) * 58 };
        h.head.x = h.rest.x + (end.x - h.rest.x) * p * p;
        h.head.y = h.rest.y + (end.y - h.rest.y) * p * p;
        if (p >= 1) {
          h.phase = "hold";
          h.t = 0;
          h.dur = 0.26;
          this.land(h);
        }
      } else if (h.phase === "hold") {
        if (p >= 1) this.retract(h);
      } else {
        toward({ x: h.base.x, y: h.base.y }, 8);
        if (p >= 1) this.herons.splice(i, 1);
      }
    }
  }

  private land(h: Heron) {
    this.splash(h.target, 12);
    if (this.phase !== "playing") return;
    this.sound.strike();
    this.shake = Math.max(this.shake, 5);
    for (const p of this.pads) {
      if (p.sunk <= 0 && p.up > 0.7 && dist(p, h.target) < p.r) {
        p.sunk = 4;
        if (this.koi.hidden) return;
      }
    }
    if (this.koi.hidden) return;
    const k = this.koi;
    const near = Math.min(...[0, 3, 6, 9].map((i) => dist(k.spine[i], h.target)));
    if (near < STRIKE_RADIUS) {
      if (k.leapT < 0) {
        this.hurt();
        return;
      }
    }
    if (near < 82 && k.safe <= 0) {
      this.addScore(25, k.spine[0], "Close call ", true);
      this.emit();
    }
  }

  private hurt() {
    const k = this.koi;
    if (k.safe > 0 || k.leapT >= 0 || this.phase !== "playing") return false;
    this.hearts--;
    this.chain = 0;
    k.safe = 2;
    this.shake = 14;
    this.flash = 1;
    this.sound.hurt();
    this.splash(k.spine[0], 16);
    if (this.hearts <= 0) {
      this.phase = "dying";
      this.dyingT = 1.4;
      this.clearPointer();
      this.sound.over();
      try {
        localStorage.setItem(BEST_KEY, String(this.best));
      } catch {
        /* private mode: the best score just won't persist */
      }
    }
    this.emit();
    return true;
  }

  // ---------------------------------------------------------- hooks and pike

  private updateHooks(dt: number) {
    if (this.phase === "playing" && this.hooks.length < this.cfg.hooks) {
      this.hookT -= dt;
      if (this.hookT <= 0) {
        const left = Math.random() < 0.5;
        const y = rand(this.height * 0.25, this.height * 0.85);
        const speed = rand(48, 70) + this.level * 5;
        this.hooks.push({ x: left ? -30 : this.width + 30, y, baseY: y, vx: left ? speed : -speed, t: rand(0, 6) });
        this.hookT = rand(1.2, 2.6);
      }
    }
    for (let i = this.hooks.length - 1; i >= 0; i--) {
      const h = this.hooks[i];
      h.t += dt;
      h.x += h.vx * dt;
      h.y = h.baseY + Math.sin(h.t * 1.3) * 46;
      if (h.x < -60 || h.x > this.width + 60) this.hooks.splice(i, 1);
      else if (dist(h, this.koi.spine[0]) < 22 && this.hurt()) this.hooks.splice(i, 1);
    }
  }

  private updatePikes(dt: number) {
    const k = this.koi;
    const head = k.spine[0];
    if (this.phase === "playing" && this.pikes.length < this.cfg.pikes) {
      this.pikeT -= dt;
      if (this.pikeT <= 0) {
        const left = head.x > this.width / 2;
        const heading = left ? 0 : Math.PI;
        const x = left ? -20 : this.width + 20;
        this.pikes.push({
          spine: makeSpine(x, rand(this.height * 0.2, this.height * 0.85), heading, 18, 8),
          heading,
          speed: 60,
          swim: 0,
          spacing: 8,
          life: 12,
          hunting: false,
        });
        this.pikeT = 4;
      }
    }
    for (let i = this.pikes.length - 1; i >= 0; i--) {
      const p = this.pikes[i];
      const nose = p.spine[0];
      p.life -= dt;
      p.hunting = p.life > 0 && !k.hidden && this.phase === "playing";
      const cruise = 98 + this.level * 6;
      let want = cruise * 0.7;
      if (p.hunting) {
        const a = Math.atan2(head.y - nose.y, head.x - nose.x);
        p.heading = turnToward(p.heading, a, 1.15 * dt);
        const off = Math.abs(Math.atan2(Math.sin(a - p.heading), Math.cos(a - p.heading)));
        want = off < 0.35 && dist(nose, head) < 280 ? cruise * 1.65 : cruise;
      } else if (p.life <= 0) {
        p.heading = turnToward(p.heading, nose.x < this.width / 2 ? Math.PI : 0, 1.6 * dt);
        want = cruise;
        const tail = p.spine[p.spine.length - 1];
        if (tail.x < -30 || tail.x > this.width + 30) {
          this.pikes.splice(i, 1);
          continue;
        }
      } else p.heading += Math.sin(this.time * 0.8 + i) * dt * 0.7;
      p.speed += (want - p.speed) * (1 - Math.exp(-dt * 2.5));
      advance(p, dt);
      follow(p);
      if (k.hidden) continue;
      const bite = [0, 4, 8].some((j) => dist(k.spine[j], nose) < 25);
      const bump = [3, 7, 11].some((j) => dist(p.spine[j], head) < 19);
      if (bite || bump) this.hurt();
    }
  }

  private updateFlies(dt: number) {
    if (this.phase === "playing" && this.flies.length < 2) {
      this.flyT -= dt;
      if (this.flyT <= 0) {
        this.flies.push({
          x: Math.random() < 0.5 ? -30 : this.width + 30,
          y: rand(100, this.height - 100),
          tx: rand(100, this.width - 100),
          ty: rand(this.top + 25, this.height - 90),
          angle: 0,
          wait: 1.6,
          life: 11,
        });
        this.flyT = rand(6, 10);
      }
    }
    const k = this.koi;
    for (let i = this.flies.length - 1; i >= 0; i--) {
      const f = this.flies[i];
      f.life -= dt;
      const dx = f.tx - f.x;
      const dy = f.ty - f.y;
      const d = Math.hypot(dx, dy);
      if (d > 5) {
        const s = Math.min(d, 260 * dt);
        f.x += (dx / d) * s;
        f.y += (dy / d) * s;
        f.angle = turnToward(f.angle, Math.atan2(dy, dx), 9 * dt);
      } else {
        f.wait -= dt;
        if (f.wait <= 0) {
          f.wait = rand(1.4, 2.4);
          f.tx = clamp(f.x + rand(-190, 190), 60, this.width - 60);
          f.ty = clamp(f.y + rand(-150, 150), this.top + 15, this.height - 60);
          if (f.life <= 0) f.tx = f.x < this.width / 2 ? -80 : this.width + 80;
        }
      }
      if (f.life <= 0 && (f.x < -50 || f.x > this.width + 50)) {
        this.flies.splice(i, 1);
      } else if (this.phase === "playing" && k.leapT >= 0 && dist(f, k.spine[0]) < 48) {
        this.flies.splice(i, 1);
        this.bumpChain();
        this.addScore(50 * this.multiplier, f, "Dragonfly ", true);
        this.sound.dragonfly();
        this.emit();
      }
    }
  }

  // --------------------------------------------------------------- particles

  private splash(at: Vec, n: number) {
    this.ripples.push({ x: at.x, y: at.y, t: 0, dur: 1, size: 70 }, { x: at.x, y: at.y, t: -0.12, dur: 1, size: 44 });
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28);
      const s = rand(50, 190);
      this.drops.push({
        x: at.x,
        y: at.y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 40,
        t: 0,
        dur: rand(0.3, 0.6),
        size: rand(2, 5),
        petal: false,
      });
    }
  }

  private petals(at: Vec, n: number) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + rand(-0.3, 0.3);
      const s = rand(40, 90);
      this.drops.push({
        x: at.x,
        y: at.y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        t: 0,
        dur: rand(0.4, 0.7),
        size: rand(4, 6),
        petal: true,
      });
    }
  }

  private updateParticles(dt: number) {
    this.shake = Math.max(0, this.shake - dt * 34);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    if (this.cfg.rain) {
      this.rainT -= dt;
      while (this.rainT <= 0) {
        this.ripples.push({ x: rand(0, this.width), y: rand(0, this.height), t: 0, dur: 0.7, size: rand(8, 18) });
        this.rainT += 0.03;
      }
    }
    for (const r of this.ripples) r.t += dt;
    for (const p of this.popups) p.t += dt;
    for (const d of this.drops) {
      d.t += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= 1 - dt * 2.5;
      d.vy = d.vy * (1 - dt * 2.5) + (d.petal ? 0 : 160 * dt);
    }
    this.ripples = this.ripples.filter((r) => r.t < r.dur);
    this.popups = this.popups.filter((p) => p.t < 1.2);
    this.drops = this.drops.filter((d) => d.t < d.dur);
  }
}
