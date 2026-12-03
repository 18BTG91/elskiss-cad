import type {
  ComponentProps,
  Fill,
  Primitive,
  Rect,
  SymbolCategory,
  SymbolDef,
  TerminalDef,
} from '../model/types';

/**
 * Byggstenar för symbolbiblioteket. Alla symboler skapas via `sym()` som
 * räknar ut omslutande rektangel automatiskt – inga handräknade bounds.
 */

export const r2 = (v: number) => Math.round(v * 100) / 100;
const DEG = Math.PI / 180;

// ---------------------------------------------------------------- Primitiver

export const line = (...points: number[]): Primitive => ({ kind: 'line', points: points.map(r2) });
export const dashed = (...points: number[]): Primitive => ({ kind: 'line', points: points.map(r2), dash: [4, 3] });
export const poly = (fill: Fill | undefined, ...points: number[]): Primitive => ({
  kind: 'line',
  points: points.map(r2),
  closed: true,
  fill,
});
export const circle = (x: number, y: number, r: number, fill?: Fill): Primitive => ({ kind: 'circle', x, y, r, fill });
export const rect = (x: number, y: number, w: number, h: number, fill?: Fill): Primitive => ({
  kind: 'rect',
  x,
  y,
  w,
  h,
  fill,
});
export const arc = (x: number, y: number, r: number, start: number, end: number): Primitive => ({
  kind: 'arc',
  x,
  y,
  r,
  start,
  end,
});
export const text = (
  x: number,
  y: number,
  t: string,
  size: number,
  opts: { bold?: boolean; dy?: number } = {},
): Primitive => ({ kind: 'text', x, y, text: t, size, ...opts });

export const term = (id: string, x: number, y: number): TerminalDef => ({ id, x, y });

/** Kryss i en cirkel med radie r (belysningssymbol). */
export const cross = (r: number): Primitive[] => {
  const d = r2(r * Math.SQRT1_2);
  return [line(-d, -d, d, d), line(-d, d, d, -d)];
};

/** Pilspets med spetsen i (x,y), riktning `deg` (grader, y nedåt). */
export function arrowHead(x: number, y: number, deg: number, len = 5, spread = 3): Primitive {
  const dx = Math.cos(deg * DEG);
  const dy = Math.sin(deg * DEG);
  const bx = x - len * dx;
  const by = y - len * dy;
  return line(bx - spread * dy, by + spread * dx, x, y, bx + spread * dy, by - spread * dx);
}

export function arrow(x1: number, y1: number, x2: number, y2: number): Primitive[] {
  const deg = Math.atan2(y2 - y1, x2 - x1) / DEG;
  return [line(x1, y1, x2, y2), arrowHead(x2, y2, deg)];
}

/** Brytararm från plansymbolens cirkel (r=6) med `ticks` streck (= antal poler). */
export function switchArm(deg: number, ticks = 1): Primitive[] {
  const dx = Math.cos(deg * DEG);
  const dy = Math.sin(deg * DEG);
  const len = 22.6;
  const out = [line(6 * dx, 6 * dy, len * dx, len * dy)];
  for (let i = 0; i < ticks; i++) {
    const d = len - i * 5;
    out.push(line(d * dx, d * dy, d * dx - 7 * dy, d * dy + 7 * dx));
  }
  return out;
}

/** Sol med strålar. */
export const sun = (cx: number, cy: number): Primitive[] => [
  circle(cx, cy, 4),
  ...Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    return line(cx + 6 * Math.cos(a), cy + 6 * Math.sin(a), cx + 9 * Math.cos(a), cy + 9 * Math.sin(a));
  }),
];

/** Nedre halvan av en cirkel, fylld (t.ex. takuttag). */
export const halfDisc = (r: number): Primitive =>
  poly(
    'solid',
    ...Array.from({ length: 9 }, (_, i) => {
      const a = (i * Math.PI) / 8;
      return [r * Math.cos(a), r * Math.sin(a)];
    }).flat(),
  );

/** Plansymbol: cirkel med text, ansluts i centrum. */
export const labeledCircle = (label: string, r = 11, size = 8): Primitive[] => [
  circle(0, 0, r, 'white'),
  text(0, 0, label, size, { bold: true }),
];

/** Apparatlåda med text och stam ned till anslutningen (0,20). */
export const labeledBox = (label: string, w = 32, h = 24, size = 9): Primitive[] => [
  line(0, h / 2, 0, 20),
  rect(-w / 2, -h / 2, w, h, 'white'),
  text(0, 0, label, size, { bold: true }),
];

// ---------------------------------------------------------------- Schemadelar

/** Standardanslutningar för tvåpoliga schemasymboler: 1 överst, 2 nederst. */
export const TWO = [term('1', 0, -40), term('2', 0, 40)];

/** Ledare från anslutning till symbolkropp: (x,-40)→(x,top) och (x,bottom)→(x,40). */
export const leads = (top: number, bottom: number, x = 0): Primitive[] => [line(x, -40, x, top), line(x, bottom, x, 40)];

/** Manöverspole (A1 överst, A2 nederst). */
export const coil = (x: number): Primitive[] => [line(x, -40, x, -12), rect(x - 10, -12, 20, 24, 'white'), line(x, 12, x, 40)];
export const coilTerminals = (x: number): TerminalDef[] => [term('A1', x, -40), term('A2', x, 40)];

/** Slutande kontakt (NO). `main` = kontaktorfunktion (båge vid fasta kontakten). */
export const noContact = (x: number, main = false): Primitive[] => [
  line(x, 40, x, 16),
  line(x, 16, x - 12, -14),
  line(x, -16, x, -40),
  ...(main ? [arc(x, -12, 4, 180, 360)] : []),
];

/** Brytande kontakt (NC). Armens mittpunkt ≈ (x+6.5, -1.5). */
export const ncContact = (x: number): Primitive[] => [
  line(x, 40, x, 16),
  line(x, 16, x + 13, -19),
  line(x, -40, x, -16, x + 12, -16),
];

/** Dvärgbrytarpol. Armens mittpunkt = (x-7, 2). */
export const mcbPole = (x: number): Primitive[] => [
  line(x, 40, x, 16),
  line(x, 16, x - 14, -12),
  line(x, -16, x, -40),
  line(x - 4, -20, x + 4, -12),
  line(x - 4, -12, x + 4, -20),
];

/** Brytarpol utan funktionstecken. Armens mittpunkt = (x-6, 3). */
export const plainPole = (x: number): Primitive[] => [line(x, 40, x, 16), line(x, 16, x - 12, -10), line(x, -16, x, -40)];

/** x-positioner och anslutningar (1-2, 3-4, …) för flerpoliga apparater med 40 i delning. */
export function poles(n: number) {
  const xs = Array.from({ length: n }, (_, i) => i * 40);
  const terminals = xs.flatMap((x, i) => [term(String(i * 2 + 1), x, -40), term(String(i * 2 + 2), x, 40)]);
  return { xs, last: xs[xs.length - 1], terminals };
}

// ---------------------------------------------------------------- Fabrik

export interface SymInput {
  type: string;
  name: string;
  category: SymbolCategory;
  prefix: string;
  primitives: Primitive[];
  terminals: TerminalDef[];
  description?: string;
}

export function sym(i: SymInput): SymbolDef {
  const defaultProps: Partial<ComponentProps> | undefined = i.description ? { description: i.description } : undefined;
  return {
    type: i.type,
    name: i.name,
    category: i.category,
    prefix: i.prefix,
    primitives: i.primitives,
    terminals: i.terminals,
    bounds: computeBounds(i.primitives, i.terminals),
    defaultProps,
  };
}

export function computeBounds(primitives: Primitive[], terminals: TerminalDef[], pad = 2): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const add = (x: number, y: number) => {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  };
  for (const p of primitives) {
    switch (p.kind) {
      case 'line':
        for (let k = 0; k < p.points.length; k += 2) add(p.points[k], p.points[k + 1]);
        break;
      case 'circle':
      case 'arc':
        add(p.x - p.r, p.y - p.r);
        add(p.x + p.r, p.y + p.r);
        break;
      case 'rect':
        add(p.x, p.y);
        add(p.x + p.w, p.y + p.h);
        break;
      case 'text': {
        const w = p.text.length * p.size * 0.6;
        const cy = p.y + (p.dy ?? 0);
        add(p.x - w / 2, cy - p.size / 2);
        add(p.x + w / 2, cy + p.size / 2);
        break;
      }
    }
  }
  for (const t of terminals) add(t.x, t.y);
  return { x: r2(x0 - pad), y: r2(y0 - pad), w: r2(x1 - x0 + pad * 2), h: r2(y1 - y0 + pad * 2) };
}
