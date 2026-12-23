import { COMBO_TIME, type Snapshot } from "../game/engine";
import { cn } from "../utils/cn";

const plate = "rounded-md border-2 border-ink bg-paper text-ink";

function LifeFish({ alive }: { alive: boolean }) {
  return (
    <svg viewBox="0 0 30 16" className="h-4 w-7" aria-hidden="true">
      <path
        d="M2 8C6 2 14 1 21 7L28 2.5C27 6 27 10 28 13.5L21 9C14 15 6 14 2 8Z"
        className={cn("stroke-ink", alive ? "fill-vermilion" : "fill-transparent opacity-35")}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.currentTarget.blur();
        onClick();
      }}
      className={cn(plate, "pointer-events-auto grid size-11 place-items-center hover:bg-ochre")}
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

interface Props {
  s: Snapshot;
  onPause: () => void;
  onMute: () => void;
}

export function Hud({ s, onPause, onMute }: Props) {
  return (
    <div className="hud pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 sm:grid sm:grid-cols-[1fr_auto_1fr]">
      <div className={cn(plate, "min-w-36 justify-self-start px-3 pt-1.5 pb-2 sm:min-w-36")}>
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-display text-2xl leading-none sm:text-3xl" aria-label={`Score ${s.score}`}>
            {s.score}
          </span>
        </div>
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink/15">
          {s.chain > 0 && (
            <div
              key={s.chainKey}
              className="combo-bar h-full bg-vermilion"
              style={{
                animationDuration: `${COMBO_TIME}s`,
                animationPlayState: s.phase === "paused" ? "paused" : "running",
              }}
            />
          )}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex gap-0.5" role="img" aria-label={`${s.hearts} of 3 lives left`}>
          {[0, 1, 2].map((i) => (
            <LifeFish key={i} alive={i < s.hearts} />
          ))}
          </div>
          <span
            className={cn("font-display text-sm leading-none text-vermilion", s.multiplier < 2 && "invisible")}
          >
            ×{s.multiplier}
          </span>
        </div>
      </div>

      <div className={cn(plate, "px-3 pt-1.5 pb-2 text-center sm:min-w-52")}>
        <p className="text-sm leading-tight font-bold whitespace-nowrap">
          {s.level}. {s.levelName}
        </p>
        <div
          className="mt-1.5 h-2 overflow-hidden rounded-full border border-ink bg-ink/10"
          role="progressbar"
          aria-label="Blossoms eaten this level"
          aria-valuemin={0}
          aria-valuemax={s.quota}
          aria-valuenow={s.eaten}
        >
          <div
            className="h-full origin-left bg-ochre transition-transform duration-200"
            style={{ transform: `scaleX(${s.eaten / s.quota})` }}
          />
        </div>
        <p className="mt-1 text-xs leading-tight whitespace-nowrap">
          {s.eaten} / {s.quota} blossoms
        </p>
      </div>

      <div className="flex flex-col gap-2 justify-self-end sm:flex-row">
        <IconButton label={s.muted ? "Turn sound on" : "Turn sound off"} onClick={onMute}>
          <path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.500Z" fill="currentColor" />
          {s.muted ? <path d="m16 9.500 5 5m0-5-5 5" /> : <path d="M16 9a4.500 4.500 0 0 1 0 6m2.800-8.500a8 8 0 0 1 0 11" />}
        </IconButton>
        <IconButton label="Pause" onClick={onPause}>
          <path d="M8.500 6v12m7-12v12" strokeWidth="3.600" />
        </IconButton>
      </div>
    </div>
  );
}
