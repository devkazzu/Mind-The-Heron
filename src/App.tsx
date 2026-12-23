import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Hud } from "./components/Hud";
import { OverScreen, PauseScreen, TitleScreen } from "./components/Screens";
import { Engine } from "./game/engine";
import { render } from "./game/render";
import { cn } from "./utils/cn";

const STICK = 46;

const DIRECTIONS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};

export default function App() {
  const [game] = useState(() => new Engine());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stickRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const s = useSyncExternalStore(game.subscribe, game.getSnapshot);

  // Canvas sizing and the frame loop
  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let dpr = 1;
    let raf = 0;
    let last = performance.now();

    const fit = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      game.touch = window.matchMedia("(any-pointer: coarse)").matches;
      game.resize(w, h);
    };
    const frame = (now: number) => {
      const dt = Math.min(0.034, (now - last) / 1000);
      last = now;
      game.update(dt);
      render(ctx, game, dpr, calm.matches);
      raf = requestAnimationFrame(frame);
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { game: Engine }).game = game;
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [game]);

  // Keyboard
  useEffect(() => {
    const held = new Set<string>();
    const sync = () => {
      let x = 0;
      let y = 0;
      held.forEach((code) => {
        x += DIRECTIONS[code][0];
        y += DIRECTIONS[code][1];
      });
      game.setKeys(Math.sign(x), Math.sign(y));
    };
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const playing = game.getSnapshot().phase === "playing";
      if (e.code in DIRECTIONS) {
        held.add(e.code);
        sync();
        if (playing) e.preventDefault();
      } else if (e.code === "Space" && playing) {
        const onButton = e.target instanceof HTMLButtonElement;
        if (onButton) return;
        e.preventDefault();
        if (!e.repeat) game.leap();
      } else if ((e.code === "Escape" || e.code === "KeyP") && !e.repeat) game.togglePause();
      else if (e.code === "KeyM" && !e.repeat) game.toggleMute();
    };
    const up = (e: KeyboardEvent) => {
      if (held.delete(e.code)) sync();
    };
    const away = () => {
      held.clear();
      sync();
      game.pause();
    };
    const hidden = () => document.hidden && away();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", away);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", away);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [game]);

  const showStick = (x: number, y: number, on: boolean) => {
    const el = stickRef.current;
    if (!el) return;
    el.style.opacity = on ? "1" : "0";
    el.style.transform = `translate(${x}px, ${y}px)`;
  };

  const pointerDown = (e: React.PointerEvent) => {
    if (s.phase !== "playing") return;
    // A second finger anywhere on the pond leaps, so both thumbs stay free.
    if (drag.current) {
      if (e.pointerId !== drag.current.id) game.leap();
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (e.pointerType === "mouse") game.setCursor(e.clientX, e.clientY);
    else showStick(e.clientX, e.clientY, true);
  };

  const pointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (e.pointerType === "mouse") {
      game.setCursor(e.clientX, e.clientY);
      return;
    }
    let dx = e.clientX - d.x;
    let dy = e.clientY - d.y;
    const len = Math.hypot(dx, dy);
    if (len > STICK) {
      // Drag the anchor along so a change of direction registers at once.
      d.x += dx * (1 - STICK / len);
      d.y += dy * (1 - STICK / len);
      dx *= STICK / len;
      dy *= STICK / len;
    }
    game.setStick(len < 6 ? null : { x: dx / STICK, y: dy / STICK });
    showStick(d.x, d.y, true);
  };

  const pointerUp = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    game.clearPointer();
    showStick(e.clientX, e.clientY, false);
  };

  const inPlay = s.phase !== "title" && s.phase !== "over";

  return (
    <div className="fixed inset-0 overflow-hidden">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 size-full touch-none"
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerUp}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="A koi pond seen from above"
        role="img"
      />

      <div
        ref={stickRef}
        className="pointer-events-none absolute top-0 left-0 opacity-0 transition-opacity duration-150"
        aria-hidden="true"
      >
        <div className="-mt-12 -ml-12 size-24 rounded-full border-2 border-dashed border-paper/80" />
      </div>

      {inPlay && <Hud s={s} onPause={() => game.togglePause()} onMute={() => game.toggleMute()} />}

      {inPlay && s.banner && (
        <div
          key={s.level}
          role="status"
          className="banner pointer-events-none absolute inset-x-0 top-[24%] flex flex-col items-center gap-3 px-5 text-center"
          style={{ animationPlayState: s.phase === "paused" ? "paused" : "running" }}
        >
          <p className="font-display text-[clamp(2.5rem,min(11vw,17vh),6.5rem)] leading-none tracking-[-0.02em] text-paper [paint-order:stroke_fill] [-webkit-text-stroke:0.14em_var(--color-ink)]">
            {s.levelName}
          </p>
          <p className="rounded-md border-2 border-ink bg-paper px-4 py-2 text-base font-bold text-balance">{s.note}</p>
        </div>
      )}

      {inPlay && (
        <button
          type="button"
          tabIndex={-1}
          onPointerDown={(e) => {
            e.preventDefault();
            game.leap();
          }}
          className={cn(
            "absolute right-[max(1.25rem,env(safe-area-inset-right))] bottom-[max(1.5rem,env(safe-area-inset-bottom))] hidden size-24 touch-none place-items-center rounded-full border-[3px] border-ink font-display text-lg any-pointer-coarse:grid",
            s.leapReady ? "bg-vermilion text-paper" : "bg-paper text-ink/60",
          )}
        >
          Leap
        </button>
      )}

      {s.phase === "title" && <TitleScreen best={s.best} onStart={() => game.start()} />}
      {s.phase === "paused" && <PauseScreen onResume={() => game.togglePause()} onRestart={() => game.start()} />}
      {s.phase === "over" && <OverScreen s={s} onRestart={() => game.start()} />}
    </div>
  );
}
