export type RGB = [number, number, number];

export interface Palette {
  far: RGB;
  mid: RGB;
  near: RGB;
  line: RGB;
  pad: RGB;
}

interface Hour {
  name: string;
  palette: Palette;
  rain?: boolean;
  night?: boolean;
}

export interface LevelConfig extends Hour {
  quota: number;
  heronEvery: number;
  aimTime: number;
  lockTime: number;
  lead: number;
  maxHerons: number;
  hooks: number;
  pikes: number;
  pads: number;
  growth: number;
  note: string;
}

const HOURS: Hour[] = [
  {
    name: "Dawn",
    palette: { far: [240, 184, 142], mid: [138, 186, 170], near: [84, 150, 143], line: [250, 236, 212], pad: [62, 112, 88] },
  },
  {
    name: "Morning",
    palette: { far: [205, 226, 190], mid: [104, 182, 165], near: [58, 146, 140], line: [238, 248, 226], pad: [50, 112, 78] },
  },
  {
    name: "Noon",
    palette: { far: [160, 216, 208], mid: [66, 160, 174], near: [34, 118, 142], line: [226, 246, 240], pad: [46, 118, 84] },
  },
  {
    name: "Rain",
    rain: true,
    palette: { far: [172, 184, 178], mid: [110, 138, 144], near: [72, 103, 114], line: [222, 230, 226], pad: [56, 92, 78] },
  },
  {
    name: "Dusk",
    palette: { far: [244, 162, 84], mid: [172, 106, 98], near: [98, 72, 92], line: [255, 214, 170], pad: [58, 82, 72] },
  },
  {
    name: "Night",
    night: true,
    palette: { far: [34, 62, 86], mid: [28, 66, 92], near: [16, 42, 64], line: [142, 180, 196], pad: [34, 84, 76] },
  },
];

const NOTES: Record<number, string> = {
  1: "Eat blossoms. Leap when the red ring closes.",
  2: "Hooks are drifting through. Don't take the bait.",
  3: "The heron is quicker now, and there are two.",
  4: "A pike has moved in. It loses you under lily pads.",
  5: "More hooks, fewer places to hide.",
  6: "Dark water. Watch for shapes at the edge of the light.",
};

export function levelConfig(n: number): LevelConfig {
  const hour = HOURS[(n - 1) % HOURS.length];
  const day = Math.floor((n - 1) / HOURS.length) + 1;
  return {
    ...hour,
    name: day > 1 ? `${hour.name}\u00a0${day}` : hour.name,
    quota: Math.min(24, 6 + n * 2),
    heronEvery: Math.max(1.4, 4.4 - n * 0.36),
    aimTime: Math.max(0.5, 1.2 - n * 0.07),
    lockTime: Math.max(0.28, 0.54 - n * 0.025),
    lead: Math.min(1, 0.4 + n * 0.08),
    maxHerons: n < 3 ? 1 : n < 7 ? 2 : 3,
    hooks: n < 2 ? 0 : Math.min(4, 1 + Math.floor((n - 1) / 2)),
    pikes: n < 4 ? 0 : Math.min(3, 1 + Math.floor((n - 4) / 3)),
    pads: Math.max(2, 5 - Math.floor(n / 3)),
    growth: Math.min(1.4, 1 + (n - 1) * 0.05),
    note: NOTES[n] ?? "Everything is faster. You are bigger.",
  };
}
