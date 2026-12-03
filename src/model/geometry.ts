import { SYMBOLS } from '../symbols/library';
import type { ComponentInstance, Project, Rect, Vec2, Wire } from './types';

export const snap = (v: number, grid: number) => Math.round(v / grid) * grid;

const round = (v: number) => Math.round(v * 1000) / 1000;

export const toVec = (flat: number[]): Vec2[] => {
  const out: Vec2[] = [];
  for (let i = 0; i < flat.length; i += 2) out.push({ x: flat[i], y: flat[i + 1] });
  return out;
};

export const toFlat = (pts: Vec2[]): number[] => pts.flatMap((p) => [p.x, p.y]);

type Placement = Pick<ComponentInstance, 'x' | 'y' | 'rotation' | 'mirrored'>;

/** Lokal symbolpunkt → världskoordinat. Samma ordning som Konva: spegla, rotera, flytta. */
export function transformPoint(c: Placement, p: Vec2): Vec2 {
  const lx = c.mirrored ? -p.x : p.x;
  const a = (c.rotation * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return { x: round(c.x + lx * cos - p.y * sin), y: round(c.y + lx * sin + p.y * cos) };
}

export function terminalWorld(c: ComponentInstance, terminalId: string): Vec2 | null {
  const t = SYMBOLS[c.type]?.terminals.find((t) => t.id === terminalId);
  return t ? transformPoint(c, t) : null;
}

export function componentBounds(c: ComponentInstance): Rect {
  const b = SYMBOLS[c.type]?.bounds ?? { x: -10, y: -10, w: 20, h: 20 };
  const corners = [
    { x: b.x, y: b.y },
    { x: b.x + b.w, y: b.y },
    { x: b.x, y: b.y + b.h },
    { x: b.x + b.w, y: b.y + b.h },
  ].map((p) => transformPoint(c, p));
  return boundsOf(corners);
}

export function boundsOf(pts: Vec2[]): Rect {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export function unionRects(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  return boundsOf(rects.flatMap((r) => [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y + r.h }]));
}

/** Omslutande rektangel för allt synligt innehåll (för export och "anpassa vy"). */
export function contentBounds(project: Project): Rect | null {
  const visible = (id: string) => project.layers.find((l) => l.id === id)?.visible !== false;
  const rects: Rect[] = [];
  if (visible('symbols')) rects.push(...project.components.map(componentBounds));
  if (visible('wiring')) for (const w of project.wires) rects.push(boundsOf(toVec(w.points)));
  const bg = project.background;
  if (bg && visible('background')) {
    rects.push({ x: bg.x, y: bg.y, w: bg.width * bg.scale, h: bg.height * bg.scale });
  }
  return unionRects(rects);
}

// ---------------------------------------------------------------- Ortogonal dragning

/** Väg från a till b med högst en brytpunkt (L-form). */
export function orthoRoute(a: Vec2, b: Vec2, horizontalFirst: boolean): Vec2[] {
  if (a.x === b.x || a.y === b.y) return [b];
  return horizontalFirst ? [{ x: b.x, y: a.y }, b] : [{ x: a.x, y: b.y }, b];
}

/** Standardriktning: följ den dominerande axeln; Shift inverterar. */
export function preferHorizontal(a: Vec2, b: Vec2, invert: boolean): boolean {
  const h = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
  return invert ? !h : h;
}

/** Tar bort dubbletter och mellanpunkter som ligger på en rak linje. */
export function simplify(pts: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (!last || last.x !== p.x || last.y !== p.y) out.push(p);
  }
  let i = 1;
  while (i < out.length - 1) {
    const [a, b, c] = [out[i - 1], out[i], out[i + 1]];
    if ((a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y)) out.splice(i, 1);
    else i++;
  }
  return out;
}

/**
 * Flyttar en ände av en ortogonal ledning till p och behåller 90°-vinklarna
 * genom att justera grannpunkten (eller lägga till en brytpunkt).
 */
export function moveEndpoint(flat: number[], atStart: boolean, p: Vec2): number[] {
  const pts = toVec(flat);
  if (pts.length < 2) return flat;
  const i = atStart ? 0 : pts.length - 1;
  const j = atStart ? 1 : pts.length - 2;
  const old = pts[i];
  const nb = { ...pts[j] };
  const horizontal = old.y === nb.y && old.x !== nb.x;

  if (pts.length === 2) {
    pts[i] = p;
    if (p.x !== nb.x && p.y !== nb.y) {
      pts.splice(1, 0, horizontal ? { x: p.x, y: nb.y } : { x: nb.x, y: p.y });
    }
  } else {
    if (horizontal) nb.y = p.y;
    else nb.x = p.x;
    pts[j] = nb;
    pts[i] = p;
  }
  return toFlat(simplify(pts));
}

/** Uppdaterar alla ledningar som är anslutna till en komponent efter flytt/rotation. */
export function reattachWires(components: ComponentInstance[], wires: Wire[], componentId: string): Wire[] {
  const comp = components.find((c) => c.id === componentId);
  if (!comp) return wires;
  return wires.map((w) => {
    let points = w.points;
    if (w.from?.componentId === componentId) {
      const p = terminalWorld(comp, w.from.terminalId);
      if (p) points = moveEndpoint(points, true, p);
    }
    if (w.to?.componentId === componentId) {
      const p = terminalWorld(comp, w.to.terminalId);
      if (p) points = moveEndpoint(points, false, p);
    }
    return points === w.points ? w : { ...w, points };
  });
}

// ---------------------------------------------------------------- Etiketter

export function componentLabelPos(c: ComponentInstance): Vec2 {
  const b = componentBounds(c);
  return { x: b.x + b.w + 4, y: b.y - 2 };
}

/** Etikett i CAD-stil: "F1 (10 A)", med grupp efter: "S1 (Hall) · gr 3". */
export function componentLabel(c: ComponentInstance): string {
  const { designation, description, group } = c.props;
  const d = description.trim();
  const short = d.length > 18 ? `${d.slice(0, 17)}…` : d;
  const head = [designation, short && `(${short})`].filter(Boolean).join(' ');
  return [head, group && `gr ${group}`].filter(Boolean).join(' · ');
}

export function wireLabel(w: Wire): string {
  return [w.label, w.cable].filter(Boolean).join(' ');
}

/** Etikett vid mitten av ledningens längsta segment. */
export function wireLabelPos(w: Wire): Vec2 {
  const pts = toVec(w.points);
  let best = 0;
  let bestLen = -1;
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.abs(pts[i + 1].x - pts[i].x) + Math.abs(pts[i + 1].y - pts[i].y);
    if (len > bestLen) [best, bestLen] = [i, len];
  }
  const a = pts[best];
  const b = pts[best + 1] ?? a;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  return a.y === b.y ? { x: mid.x - 10, y: mid.y - 16 } : { x: mid.x + 5, y: mid.y - 6 };
}
