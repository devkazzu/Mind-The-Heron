import {
  LEAP_TIME,
  STRIKE_RADIUS,
  type Blossom,
  type Dragonfly,
  type Engine,
  type Heron,
  type Hook,
  type Koi,
  type Pad,
  type Pike,
  type Vec,
} from "./engine";
import type { RGB } from "./levels";

const INK = "#1b2a33";
const CREAM = "#fbf3e2";
const RED = "#d8412a";
const OCHRE = "#e6a52e";
const TAU = Math.PI * 2;

const rgb = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

// Fixed scatter for water marks and river stones, in 0..1 space.
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
const rnd = seeded(4021);
const WAVES = Array.from({ length: 46 }, () => ({ x: rnd(), y: rnd(), w: 26 + rnd() * 60, p: rnd() * TAU, v: rnd() }));
const STONES = Array.from({ length: 20 }, () => ({
  x: rnd(),
  y: 0.16 + rnd() * 0.84,
  r: 14 + rnd() * 38,
  q: 0.55 + rnd() * 0.35,
  a: rnd() * 3,
}));
const SPARKS = Array.from({ length: 16 }, () => ({ x: rnd(), y: rnd(), p: rnd() * TAU, v: 0.3 + rnd() * 0.5 }));

let grain: HTMLCanvasElement | null = null;
function paperGrain() {
  if (grain) return grain;
  grain = document.createElement("canvas");
  grain.width = grain.height = 220;
  const g = grain.getContext("2d")!;
  const r = seeded(77);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(255,248,230,.10)" : "rgba(20,30,40,.08)";
    g.fillRect(r() * 220, r() * 220, 1 + r() * 7, 1);
  }
  return grain;
}

/** Closed, smoothed outline around a chain of points with a width at each one. */
function ribbon(pts: Vec[], width: (u: number) => number, nose = 0): Path2D {
  const n = pts.length;
  const left: Vec[] = [];
  const right: Vec[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / l;
    const ny = (b.x - a.x) / l;
    const w = width(i / (n - 1));
    left.push({ x: pts[i].x + nx * w, y: pts[i].y + ny * w });
    right.push({ x: pts[i].x - nx * w, y: pts[i].y - ny * w });
  }
  const loop = [...left, ...right.reverse()];
  if (nose) {
    const a = Math.atan2(pts[0].y - pts[1].y, pts[0].x - pts[1].x);
    loop.push({ x: pts[0].x + Math.cos(a) * nose, y: pts[0].y + Math.sin(a) * nose });
  }
  const path = new Path2D();
  const mid = (a: Vec, b: Vec) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const s = mid(loop[loop.length - 1], loop[0]);
  path.moveTo(s.x, s.y);
  loop.forEach((p, i) => {
    const m = mid(p, loop[(i + 1) % loop.length]);
    path.quadraticCurveTo(p.x, p.y, m.x, m.y);
  });
  path.closePath();
  return path;
}

function profile(stops: [number, number][]) {
  return (u: number) => {
    for (let i = 1; i < stops.length; i++) {
      const [u1, w1] = stops[i];
      const [u0, w0] = stops[i - 1];
      if (u <= u1) {
        const t = (u - u0) / (u1 - u0);
        return w0 + (w1 - w0) * t * t * (3 - 2 * t);
      }
    }
    return stops[stops.length - 1][1];
  };
}
const KOI_BODY = profile([[0, 0.52], [0.16, 0.86], [0.38, 1], [0.72, 0.56], [1, 0.2]]);
const PIKE_BODY = profile([[0, 0.3], [0.2, 0.66], [0.45, 0.9], [0.8, 0.66], [1, 0.24]]);

function sway(spine: Vec[], swim: number, amp: number): Vec[] {
  return spine.map((p, i) => {
    const a = spine[Math.max(0, i - 1)];
    const b = spine[Math.min(spine.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const o = Math.sin(swim - i * 0.42) * i * amp;
    return { x: p.x - ((b.y - a.y) / l) * o, y: p.y + ((b.x - a.x) / l) * o };
  });
}

function dir(pts: Vec[], i: number) {
  const a = pts[Math.max(0, i - 1)];
  const b = pts[Math.min(pts.length - 1, i + 1)];
  return Math.atan2(a.y - b.y, a.x - b.x);
}

function fin(at: Vec, angle: number, len: number, wide: number): Path2D {
  const p = new Path2D();
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const pt = (x: number, y: number): [number, number] => [at.x + c * x - s * y, at.y + s * x + c * y];
  p.moveTo(...pt(0, -wide * 0.25));
  p.quadraticCurveTo(...pt(len * 0.6, -wide), ...pt(len, -wide * 0.15));
  p.quadraticCurveTo(...pt(len * 0.8, wide * 0.7), ...pt(0, wide * 0.4));
  p.closePath();
  return p;
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU);
}

function water(ctx: CanvasRenderingContext2D, g: Engine) {
  const { width: W, height: H, palette: p, time } = g;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, rgb(p.far));
  grad.addColorStop(0.3, rgb(p.mid));
  grad.addColorStop(1, rgb(p.near));
  ctx.fillStyle = grad;
  ctx.fillRect(-30, -30, W + 60, H + 60);

  ctx.fillStyle = rgb(shade(p.near, 0.55), 0.17);
  for (const s of STONES) {
    ellipse(ctx, s.x * W, s.y * H, s.r, s.r * s.q, s.a);
    ctx.fill();
  }

  ctx.lineCap = "round";
  ctx.lineWidth = 1.6;
  for (const w of WAVES) {
    const x = ((w.x * (W + 200) + time * (4 + w.v * 7)) % (W + 200)) - 100;
    const y = w.y * H + Math.sin(time * 0.6 + w.p) * 4;
    ctx.strokeStyle = rgb(p.line, 0.16 + 0.24 * (0.5 + 0.5 * Math.sin(time * 0.8 + w.p)));
    ctx.beginPath();
    ctx.moveTo(x - w.w, y);
    ctx.bezierCurveTo(x - w.w * 0.5, y - 9, x - w.w * 0.1, y + 7, x + w.w * 0.3, y - 1);
    ctx.quadraticCurveTo(x + w.w * 0.7, y - 7, x + w.w, y);
    ctx.stroke();
  }
}

function ripples(ctx: CanvasRenderingContext2D, g: Engine) {
  for (const r of g.ripples) {
    if (r.t < 0) continue;
    const u = r.t / r.dur;
    const size = r.size * (1 - (1 - u) * (1 - u));
    ctx.strokeStyle = rgb(g.palette.line, (1 - u) * 0.75);
    ctx.lineWidth = 2.4 * (1 - u) + 0.4;
    ellipse(ctx, r.x, r.y, size, size * 0.86);
    ctx.stroke();
  }
}

function pad(ctx: CanvasRenderingContext2D, g: Engine, p: Pad) {
  if (p.up <= 0) return;
  const r = p.r * (0.55 + 0.45 * p.up);
  const leaf = new Path2D();
  leaf.moveTo(r * 0.12, 0);
  leaf.lineTo(Math.cos(0.2) * r, Math.sin(0.2) * r);
  leaf.arc(0, 0, r, 0.2, TAU - 0.2);
  leaf.closePath();

  ctx.save();
  ctx.globalAlpha = p.up;
  ctx.translate(p.x + 7, p.y + 11);
  ctx.rotate(p.rot);
  ctx.fillStyle = "rgba(16,34,42,.24)";
  ctx.fill(leaf);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = p.up * 0.94;
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.fillStyle = rgb(g.palette.pad);
  ctx.fill(leaf);
  ctx.strokeStyle = rgb(shade(g.palette.pad, 1.5), 0.75);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 1; i < 10; i++) {
    const a = 0.2 + (i / 10) * (TAU - 0.4);
    ctx.moveTo(Math.cos(a) * r * 0.14, Math.sin(a) * r * 0.14);
    ctx.lineTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
  }
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = "round";
  ctx.stroke(leaf);
  if (p.flower) {
    ctx.translate(-r * 0.32, r * 0.18);
    for (const [n, len, wide, col] of [
      [8, 25, 8, "#f6c9bd"],
      [6, 17, 6.5, CREAM],
    ] as const) {
      for (let i = 0; i < n; i++) {
        ctx.save();
        ctx.rotate((i / n) * TAU + (n === 6 ? 0.3 : 0));
        ctx.beginPath();
        ctx.moveTo(2, 0);
        ctx.quadraticCurveTo(len * 0.5, -wide, len, 0);
        ctx.quadraticCurveTo(len * 0.5, wide, 2, 0);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }
    }
    ellipse(ctx, 0, 0, 5, 5);
    ctx.fillStyle = OCHRE;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function blossom(ctx: CanvasRenderingContext2D, b: Blossom, time: number) {
  const pop = Math.min(1, b.age * 3);
  const s = pop * (1 + Math.sin(time * 3 + b.x) * 0.05);
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = "rgba(16,34,42,.2)";
  ellipse(ctx, 3, 6, 14 * s, 12 * s);
  ctx.fill();
  ctx.rotate(b.rot);
  ctx.scale(s, s);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = INK;
  const shape = new Path2D();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    shape.moveTo(Math.cos(a) * 9 + 7.2, Math.sin(a) * 9);
    shape.ellipse(Math.cos(a) * 9, Math.sin(a) * 9, 7.2, 7.2, 0, 0, TAU);
  }
  ctx.stroke(shape);
  ctx.fillStyle = "#ffdcd4";
  ctx.fill(shape);
  ctx.strokeStyle = "#dd6b5c";
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
    ctx.lineTo(Math.cos(a) * 9, Math.sin(a) * 9);
  }
  ctx.stroke();
  ellipse(ctx, 0, 0, 3.4, 3.4);
  ctx.fillStyle = OCHRE;
  ctx.fill();
  ctx.restore();
}

function koi(ctx: CanvasRenderingContext2D, g: Engine, k: Koi) {
  if (k.safe > 0 && k.safe < 2 && g.getSnapshot().phase === "playing" && !g.getSnapshot().banner) {
    if (Math.sin(g.time * 26) > 0.35) return;
  }
  const grow = k.spacing / 6;
  const pts = sway(k.spine, k.swim, 0.42);
  const R = 14.5 * grow;
  const lift = k.leapT >= 0 ? Math.sin((k.leapT / LEAP_TIME) * Math.PI) : 0;
  const body = ribbon(pts, (u) => KOI_BODY(u) * R, 8 * grow);
  const flap = Math.sin(k.swim * 0.8) * 0.22 + lift * 0.35;
  const last = pts.length - 1;
  const tailA = dir(pts, last) + Math.PI + Math.sin(k.swim - last * 0.42 - 0.8) * 0.5;
  const at = (i: number, off: number): Vec => {
    const a = dir(pts, i) + Math.PI / 2;
    return { x: pts[i].x + Math.cos(a) * off, y: pts[i].y + Math.sin(a) * off };
  };
  const d4 = dir(pts, 4);
  const d9 = dir(pts, 9);
  const fins = [
    fin(at(4, R * 0.7), d4 + 2.15 + flap, 27 * grow, 13 * grow),
    fin(at(4, -R * 0.7), d4 - 2.15 - flap, 27 * grow, -13 * grow),
    fin(at(9, R * 0.5), d9 + 2.5 + flap * 0.6, 15 * grow, 7 * grow),
    fin(at(9, -R * 0.5), d9 - 2.5 - flap * 0.6, 15 * grow, -7 * grow),
    fin(pts[last], tailA + 0.36, 35 * grow, 11 * grow),
    fin(pts[last], tailA - 0.36, 35 * grow, -11 * grow),
  ];

  ctx.save();
  ctx.translate(6 + lift * 20, 9 + lift * 46);
  ctx.fillStyle = "rgba(14,28,38,.26)";
  for (const f of fins) ctx.fill(f);
  ctx.fill(body);
  ctx.restore();

  ctx.save();
  const c = pts[5];
  ctx.translate(c.x, c.y - lift * 16);
  ctx.scale(1 + lift * 0.3, 1 + lift * 0.3);
  ctx.translate(-c.x, -c.y);
  ctx.lineJoin = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  fins.forEach((f, i) => {
    ctx.fillStyle = i >= 4 ? "#f3a283" : "#fbe3cf";
    ctx.fill(f);
    ctx.stroke(f);
  });
  ctx.fillStyle = CREAM;
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = RED;
  for (const [i, off, rx, ry] of [
    [1, 0.05, 0.62, 0.55],
    [5, 0.42, 0.9, 0.72],
    [8, -0.5, 0.62, 0.5],
    [12, 0.05, 0.75, 0.7],
  ]) {
    const p = at(i, off * R);
    ellipse(ctx, p.x, p.y, rx * R, ry * R, dir(pts, i));
    ctx.fill();
  }
  ctx.fillStyle = INK;
  for (const [i, off, r] of [
    [4, -0.62, 0.24],
    [9, 0.45, 0.26],
    [13, 0.1, 0.2],
  ]) {
    const p = at(i, off * R);
    ellipse(ctx, p.x, p.y, r * R * 1.5, r * R, dir(pts, i));
    ctx.fill();
  }
  ctx.restore();
  // Dorsal fin
  ctx.beginPath();
  ctx.moveTo(pts[5].x, pts[5].y);
  for (let i = 6; i <= 10; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.stroke(body);
  // Eyes and whiskers
  const d = dir(pts, 0);
  for (const s of [1, -1]) {
    const e = at(1, s * R * 0.56);
    ctx.fillStyle = INK;
    ellipse(ctx, e.x, e.y, 2.3 * grow, 2.3 * grow);
    ctx.fill();
    const m = { x: pts[0].x + Math.cos(d) * 5 * grow, y: pts[0].y + Math.sin(d) * 5 * grow };
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(m.x, m.y);
    ctx.quadraticCurveTo(
      m.x + Math.cos(d + s * 0.7) * 8,
      m.y + Math.sin(d + s * 0.7) * 8,
      m.x + Math.cos(d + s * 1.25) * 13,
      m.y + Math.sin(d + s * 1.25) * 13,
    );
    ctx.stroke();
  }
  ctx.restore();
}

function pike(ctx: CanvasRenderingContext2D, p: Pike) {
  const pts = sway(p.spine, p.swim, 0.34);
  const body = ribbon(pts, (u) => PIKE_BODY(u) * 17, 15);
  const last = pts.length - 1;
  const ta = dir(pts, last) + Math.PI + Math.sin(p.swim - 8.4) * 0.4;
  const d12 = dir(pts, 13);
  const fins = [
    fin(pts[13], d12 + 2.4, 24, 11),
    fin(pts[13], d12 - 2.4, 24, -11),
    fin(pts[5], dir(pts, 5) + 2.3, 25, 9),
    fin(pts[5], dir(pts, 5) - 2.3, 25, -9),
    fin(pts[last], ta + 0.45, 30, 9),
    fin(pts[last], ta - 0.45, 30, -9),
  ];
  ctx.save();
  ctx.translate(6, 10);
  ctx.fillStyle = "rgba(14,28,38,.25)";
  ctx.fill(body);
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  for (const f of fins) {
    ctx.fillStyle = "#8d7a45";
    ctx.fill(f);
    ctx.stroke(f);
  }
  ctx.fillStyle = "#4c5c42";
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  ctx.strokeStyle = "#c9bd7c";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 4; i < last; i += 1.5) {
    const j = Math.floor(i);
    const a = dir(pts, j) + 1.9;
    ctx.moveTo(pts[j].x + Math.cos(a) * 6, pts[j].y + Math.sin(a) * 6);
    ctx.lineTo(pts[j].x + Math.cos(a) * 20, pts[j].y + Math.sin(a) * 20);
    ctx.moveTo(pts[j].x + Math.cos(a - 3.8) * 6, pts[j].y + Math.sin(a - 3.8) * 6);
    ctx.lineTo(pts[j].x + Math.cos(a - 3.8) * 20, pts[j].y + Math.sin(a - 3.8) * 20);
  }
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.stroke(body);
  for (const s of [1, -1]) {
    const a = dir(pts, 1) + s * 1.57;
    ellipse(ctx, pts[1].x + Math.cos(a) * 6.5, pts[1].y + Math.sin(a) * 6.5, 3.6, 3.6);
    ctx.fillStyle = p.hunting ? OCHRE : CREAM;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

function hook(ctx: CanvasRenderingContext2D, h: Hook) {
  const lean = -h.vx * 0.9;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(251,243,226,.8)";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(h.x, h.y - 18);
  ctx.quadraticCurveTo(h.x, h.y * 0.5, h.x - lean, -20);
  ctx.stroke();
  // Float
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = INK;
  ellipse(ctx, h.x, h.y - 26, 8, 10);
  ctx.fillStyle = CREAM;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = RED;
  ctx.fillRect(h.x - 12, h.y - 40, 24, 13);
  ctx.restore();
  ctx.stroke();
  // Hook
  const shape = new Path2D();
  shape.moveTo(h.x, h.y - 16);
  shape.lineTo(h.x, h.y + 6);
  shape.arc(h.x - 8, h.y + 6, 8, 0, Math.PI);
  shape.lineTo(h.x - 12, h.y + 5);
  ctx.lineJoin = "round";
  ctx.lineWidth = 6;
  ctx.stroke(shape);
  ctx.strokeStyle = "#dfe6e2";
  ctx.lineWidth = 2.6;
  ctx.stroke(shape);
}

function dragonfly(ctx: CanvasRenderingContext2D, f: Dragonfly, time: number) {
  const beat = Math.sin(time * 60) * 0.25;
  ctx.fillStyle = "rgba(14,28,38,.22)";
  ellipse(ctx, f.x + 16, f.y + 36, 13, 4, f.angle);
  ctx.fill();
  ctx.save();
  ctx.translate(f.x, f.y + Math.sin(time * 4) * 3);
  ctx.rotate(f.angle);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = INK;
  ctx.fillStyle = "rgba(255,250,235,.85)";
  for (const s of [1, -1]) {
    for (const [x, a] of [
      [5, 1.3],
      [0, 1.8],
    ]) {
      ctx.save();
      ctx.translate(x, 0);
      ctx.rotate(s * (a + beat));
      ellipse(ctx, 14, 0, 13, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.lineCap = "round";
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-22, 0);
  ctx.stroke();
  ctx.lineWidth = 3.8;
  ctx.strokeStyle = RED;
  ctx.stroke();
  ellipse(ctx, 10, 0, 4.5, 5);
  ctx.fillStyle = OCHRE;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function targetRing(ctx: CanvasRenderingContext2D, h: Heron) {
  if (h.phase !== "aim" && h.phase !== "lock") return;
  const u = Math.min(1, h.t / h.dur);
  const locked = h.phase === "lock";
  const { x, y } = h.target;
  ctx.save();
  if (locked) {
    ctx.fillStyle = "rgba(216,65,42,.32)";
    ellipse(ctx, x, y, STRIKE_RADIUS, STRIKE_RADIUS);
    ctx.fill();
  }
  const ring = locked ? STRIKE_RADIUS : STRIKE_RADIUS + (1 - u) * 46;
  ctx.globalAlpha = Math.min(1, h.t * 4 + (locked ? 1 : 0));
  if (!locked) ctx.setLineDash([11, 8]);
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = locked ? 7.5 : 5.5;
  ellipse(ctx, x, y, ring, ring, h.t * 1.4);
  ctx.stroke();
  ctx.strokeStyle = RED;
  ctx.lineWidth = locked ? 4.5 : 2.8;
  ctx.stroke();
  if (locked) {
    // Closing inner ring: when it reaches the centre, the beak lands.
    ellipse(ctx, x, y, STRIKE_RADIUS * (1 - u), STRIKE_RADIUS * (1 - u));
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.restore();
}

function heron(ctx: CanvasRenderingContext2D, h: Heron) {
  const { base, head, target } = h;
  const l = Math.hypot(head.x - base.x, head.y - base.y) || 1;
  const nx = -(head.y - base.y) / l;
  const ny = (head.x - base.x) / l;
  const a = Math.atan2(target.y - head.y, target.x - head.x);
  // The S-bend straightens as the neck extends.
  const slack = Math.max(12, 74 - l * 0.13) * h.bend;
  const c1 = { x: base.x + (head.x - base.x) * 0.3 + nx * slack, y: base.y + (head.y - base.y) * 0.3 + ny * slack };
  const c2 = { x: base.x + (head.x - base.x) * 0.72 - nx * slack, y: base.y + (head.y - base.y) * 0.72 - ny * slack };
  const pts: Vec[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const m = 1 - t;
    pts.push({
      x: m * m * m * base.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t * t * t * head.x,
      y: m * m * m * base.y + 3 * m * m * t * c1.y + 3 * m * t * t * c2.y + t * t * t * head.y,
    });
  }
  const neck = ribbon(pts, (u) => 21 - u * 10.5);
  const lift = h.phase === "hold" || h.phase === "strike" ? 0.4 : 1;

  ctx.save();
  ctx.translate(12 * lift, 26 * lift);
  ctx.fillStyle = "rgba(14,28,38,.22)";
  ctx.fill(neck);
  ctx.translate(head.x, head.y);
  ctx.rotate(a);
  ellipse(ctx, 6, 0, 20, 13);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(18, -7);
  ctx.lineTo(62, 0);
  ctx.lineTo(18, 7);
  ctx.fill();
  ctx.restore();

  ctx.lineJoin = "round";
  ctx.fillStyle = CREAM;
  ctx.strokeStyle = INK;
  ctx.fill(neck);
  ctx.save();
  ctx.clip(neck);
  // Grey-blue shading down one side, and the heron's dashed throat.
  ctx.strokeStyle = "#b9c9cb";
  ctx.lineWidth = 11;
  ctx.beginPath();
  pts.forEach((p, i) => ctx.lineTo(p.x + nx * (18 - i * 0.55), p.y + ny * (18 - i * 0.55)));
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.4;
  ctx.setLineDash([9, 8]);
  ctx.beginPath();
  pts.forEach((p) => ctx.lineTo(p.x - nx * 2, p.y - ny * 2));
  ctx.stroke();
  ctx.restore();
  ctx.lineWidth = 2.4;
  ctx.stroke(neck);

  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(a);
  ctx.lineCap = "round";
  // Crest plumes
  ctx.fillStyle = INK;
  for (const s of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(2, s * 8);
    ctx.quadraticCurveTo(-24, s * 14, -46, s * 22);
    ctx.quadraticCurveTo(-24, s * 5, -4, s * 3);
    ctx.fill();
  }
  // Beak
  ctx.beginPath();
  ctx.moveTo(16, -8);
  ctx.quadraticCurveTo(38, -5, 62, 0);
  ctx.quadraticCurveTo(38, 5, 16, 8);
  ctx.closePath();
  ctx.fillStyle = OCHRE;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(54, 0);
  ctx.stroke();
  // Head
  ellipse(ctx, 5, 0, 19, 12.5);
  ctx.fillStyle = CREAM;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = INK;
  for (const s of [1, -1]) {
    ellipse(ctx, -4, s * 11, 18, 5.5, s * -0.1);
    ctx.fill();
  }
  ctx.restore();
  ctx.lineWidth = 2.2;
  ctx.stroke();
  for (const s of [1, -1]) {
    ellipse(ctx, 13, s * 6, 3.4, 3.4);
    ctx.fillStyle = h.phase === "lock" || h.phase === "strike" ? RED : OCHRE;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
}

function night(ctx: CanvasRenderingContext2D, g: Engine) {
  if (g.dark < 0.02) return;
  const { width: W, height: H, time } = g;
  const p = g.koi.spine[3];
  const grad = ctx.createRadialGradient(p.x, p.y, 110, p.x, p.y, 400);
  grad.addColorStop(0, "rgba(6,14,28,0)");
  grad.addColorStop(1, `rgba(6,14,28,${0.74 * g.dark})`);
  ctx.fillStyle = grad;
  ctx.fillRect(-30, -30, W + 60, H + 60);
  for (const s of SPARKS) {
    const x = s.x * W + Math.sin(time * s.v + s.p) * 50;
    const y = s.y * H + Math.cos(time * s.v * 1.3 + s.p) * 34;
    const a = g.dark * (0.3 + 0.7 * Math.max(0, Math.sin(time * 1.6 * s.v + s.p * 3)));
    ctx.fillStyle = `rgba(255,214,110,${a * 0.2})`;
    ellipse(ctx, x, y, 11, 11);
    ctx.fill();
    ctx.fillStyle = `rgba(255,232,160,${a})`;
    ellipse(ctx, x, y, 2.4, 2.4);
    ctx.fill();
  }
}

export function render(ctx: CanvasRenderingContext2D, g: Engine, dpr: number, calm: boolean) {
  const { width: W, height: H } = g;
  const s = g.scale * dpr;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  if (!calm && g.shake > 0) {
    ctx.translate(Math.sin(g.time * 71) * g.shake * 0.6, Math.cos(g.time * 83) * g.shake * 0.6);
  }

  water(ctx, g);
  ripples(ctx, g);
  for (const p of g.pikes) pike(ctx, p);
  const airborne = g.koi.leapT >= 0;
  if (!airborne) koi(ctx, g, g.koi);
  for (const b of g.blossoms) blossom(ctx, b, g.time);
  for (const p of g.pads) pad(ctx, g, p);

  // Under a pad the koi is out of sight, so leave a faint tell for the player.
  if (g.koi.hidden) {
    const p = g.koi.spine[3];
    ctx.setLineDash([3, 6]);
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 2;
    ellipse(ctx, p.x, p.y, 23, 23, g.time);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (const h of g.hooks) hook(ctx, h);
  for (const f of g.flies) dragonfly(ctx, f, g.time);
  if (airborne) koi(ctx, g, g.koi);

  for (const d of g.drops) {
    const u = 1 - d.t / d.dur;
    ctx.fillStyle = d.petal ? "#ffdcd4" : CREAM;
    ctx.globalAlpha = Math.min(1, u * 2);
    ellipse(ctx, d.x, d.y, d.size, d.petal ? d.size * 0.6 : d.size, d.x * 0.1);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  night(ctx, g);
  for (const h of g.herons) targetRing(ctx, h);
  for (const h of g.herons) heron(ctx, h);

  const grainFill = ctx.createPattern(paperGrain(), "repeat");
  if (grainFill) {
    ctx.globalAlpha = 1 - g.dark * 0.6;
    ctx.fillStyle = grainFill;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  for (const p of g.popups) {
    const u = p.t / 1.2;
    const size = (p.strong ? 19 : 17) / Math.max(0.75, Math.min(1, g.scale));
    ctx.font = `400 ${size}px "Dela Gothic One", sans-serif`;
    ctx.globalAlpha = Math.min(1, (1 - u) * 2.4);
    const half = ctx.measureText(p.text).width / 2 + 8;
    const x = Math.min(W - half, Math.max(half, p.x));
    const y = p.y - 34 * (1 - (1 - u) * (1 - u));
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, x, y);
    ctx.fillStyle = p.strong ? "#ffd06a" : CREAM;
    ctx.fillText(p.text, x, y);
  }
  ctx.globalAlpha = 1;

  if (g.flash > 0) {
    ctx.fillStyle = `rgba(216,65,42,${g.flash * (calm ? 0.15 : 0.34)})`;
    ctx.fillRect(-30, -30, W + 60, H + 60);
  }
}
