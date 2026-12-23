import type { ReactNode } from "react";
import type { Snapshot } from "../game/engine";
import { cn } from "../utils/cn";

function Primary({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      autoFocus
      onClick={onClick}
      className="min-h-13 rounded-md border-2 border-ink bg-vermilion px-8 font-display text-lg text-paper transition-colors hover:bg-ink"
    >
      {children}
    </button>
  );
}

function Controls({ className }: { className?: string }) {
  const row = "flex items-baseline gap-3";
  const key = "w-24 shrink-0 font-bold";
  return (
    <dl className={cn("space-y-1.5 text-base leading-snug", className)}>
      <div className={cn(row, "pointer-coarse:hidden")}>
        <dt className={key}>Arrows</dt>
        <dd>Swim. WASD works too, or hold the mouse.</dd>
      </div>
      <div className={cn(row, "pointer-coarse:hidden")}>
        <dt className={key}>Space</dt>
        <dd>Leap over danger and catch dragonflies.</dd>
      </div>
      <div className={cn(row, "hidden pointer-coarse:flex")}>
        <dt className={key}>Drag</dt>
        <dd>Swim. Start anywhere on the pond.</dd>
      </div>
      <div className={cn(row, "hidden pointer-coarse:flex")}>
        <dt className={key}>Leap</dt>
        <dd>Jump over danger and catch dragonflies.</dd>
      </div>
      <div className={row}>
        <dt className={key}>Lily pads</dt>
        <dd>Hide underneath. One hit sinks them.</dd>
      </div>
    </dl>
  );
}

export function TitleScreen({ best, onStart }: { best: number; onStart: () => void }) {
  return (
    <main className="pointer-events-none absolute inset-0 flex flex-col justify-end p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-10 lg:p-14">
      <h1 className="font-display text-[clamp(3.4rem,min(15vw,21vh),11rem)] leading-[0.92] tracking-[-0.03em] text-ink">
        Mind
        <br />
        the Heron
      </h1>
      <div className="pointer-events-auto mt-6 flex w-full max-w-3xl flex-col gap-5 rounded-md border-2 border-ink bg-paper p-5 sm:flex-row sm:items-center sm:justify-between">
        <Controls />
        <div className="flex shrink-0 items-center gap-5 sm:flex-col sm:gap-2">
          <Primary onClick={onStart}>Start</Primary>
          {best > 0 && <p className="text-sm font-bold">Best score {best}</p>}
        </div>
      </div>
    </main>
  );
}

function Sheet({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="absolute inset-0 grid place-items-center overflow-y-auto bg-ink/55 p-5">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="w-full max-w-md rounded-md border-2 border-ink bg-paper p-6 sm:p-8"
      >
        {children}
      </section>
    </div>
  );
}

export function PauseScreen({ onResume, onRestart }: { onResume: () => void; onRestart: () => void }) {
  return (
    <Sheet label="Paused">
      <h2 className="font-display text-4xl">Paused</h2>
      <Controls className="mt-5" />
      <div className="mt-7 flex flex-wrap items-center gap-3">
        <Primary onClick={onResume}>Resume</Primary>
        <button
          type="button"
          onClick={onRestart}
          className="min-h-13 rounded-md px-4 font-bold underline decoration-2 underline-offset-4 hover:text-vermilion"
        >
          Start over
        </button>
      </div>
    </Sheet>
  );
}

export function OverScreen({ s, onRestart }: { s: Snapshot; onRestart: () => void }) {
  return (
    <Sheet label="Game over">
      <h2 className="text-lg font-bold">{s.isRecord ? "Your best swim yet" : "The pond got you"}</h2>
      <p className="mt-1 font-display text-[clamp(3.5rem,18vw,5.5rem)] leading-none text-vermilion">{s.score}</p>
      <p className="mt-4 text-base">
        You reached level {s.level}, {s.levelName}.{!s.isRecord && ` Your best score is ${s.best}.`}
      </p>
      <div className="mt-7">
        <Primary onClick={onRestart}>Swim again</Primary>
      </div>
    </Sheet>
  );
}
