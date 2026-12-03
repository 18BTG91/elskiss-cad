import { componentBounds, orthoRoute, simplify, snap, toVec } from '../model/geometry';
import type { Project, Rect, TerminalRef, Vec2 } from '../model/types';

/**
 * Pennans gester (allt i världskoordinater):
 *  - wire:     långt, öppet drag med nästan raka horisontella/vertikala delar → ledning
 *  - scribble: fram-och-tillbaka-klotter → radera det som klottras över
 *  - shape:    allt annat → skickas till symboligenkänningen
 */
export type StrokeKind = 'wire' | 'scribble' | 'shape';

export interface SnapResult {
  pos: Vec2;
  ref: TerminalRef | null;
}

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

export function pathLength(pts: Vec2[]): number {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += dist(pts[i - 1], pts[i]);
  return d;
}

export function boundsOfPoints(pts: Vec2[]): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function distToRect(p: Vec2, r: Rect): number {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w));
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h));
  return Math.hypot(dx, dy);
}

function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  if (l2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2));
  return dist(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
}

/** Douglas–Peucker: förenklar en polylinje till dess hörn. */
export function douglasPeucker(pts: Vec2[], eps: number): Vec2[] {
  if (pts.length < 3) return pts;
  let maxD = 0;
  let idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = distToSegment(pts[i], pts[0], pts[pts.length - 1]);
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD <= eps) return [pts[0], pts[pts.length - 1]];
  const left = douglasPeucker(pts.slice(0, idx + 1), eps);
  const right = douglasPeucker(pts.slice(idx), eps);
  return [...left.slice(0, -1), ...right];
}

interface Segment {
  to: Vec2;
  horizontal: boolean;
}

/** Dragets betydande delsträckor (korta krokar vid start/slut ignoreras). */
function segments(pts: Vec2[], scale: number): { segs: Segment[]; maxOffAxis: number } {
  const len = pathLength(pts);
  const simp = douglasPeucker(pts, Math.max(3, 8 / scale));
  const minSeg = Math.max(8, 0.08 * len);
  const segs: Segment[] = [];
  let maxOffAxis = 0;
  for (let i = 1; i < simp.length; i++) {
    const dx = simp[i].x - simp[i - 1].x;
    const dy = simp[i].y - simp[i - 1].y;
    if (Math.hypot(dx, dy) < minSeg) continue;
    const ang = (Math.abs(Math.atan2(dy, dx)) * 180) / Math.PI;
    const off = Math.min(ang % 90, 90 - (ang % 90));
    maxOffAxis = Math.max(maxOffAxis, off);
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const last = segs[segs.length - 1];
    if (last && last.horizontal === horizontal) last.to = simp[i];
    else segs.push({ to: simp[i], horizontal });
  }
  return { segs, maxOffAxis };
}

export function classifyStroke(pts: Vec2[], scale: number): StrokeKind {
  if (pts.length < 3) return 'shape';
  const len = pathLength(pts);
  const b = boundsOfPoints(pts);
  const diag = Math.hypot(b.w, b.h) || 1;

  // Klotter: många riktningsbyten längs huvudaxeln och lång väg i liten yta.
  const horiz = b.w >= b.h;
  const minTravel = Math.max(3, 6 / scale);
  let reversals = 0;
  let dir = 0;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    acc += horiz ? pts[i].x - pts[i - 1].x : pts[i].y - pts[i - 1].y;
    if (Math.abs(acc) >= minTravel) {
      const s = Math.sign(acc);
      if (dir && s !== dir) reversals++;
      dir = s;
      acc = 0;
    }
  }
  if (reversals >= 5 && len > 3 * diag && diag > 10) return 'scribble';

  // Ledning: långt, öppet drag där alla delar är nästan vågräta/lodräta.
  const open = dist(pts[0], pts[pts.length - 1]) > 0.35 * len;
  if (len >= 60 && open) {
    const { segs, maxOffAxis } = segments(pts, scale);
    if (segs.length >= 1 && segs.length <= 6 && maxOffAxis <= 20) return 'wire';
  }
  return 'shape';
}

/**
 * Gör om ett handritat drag till en ortogonal ledning på rutnätet.
 * Ändarna snäpps till närmaste anslutningspunkt (eller rutnätet).
 */
export function orthogonalizeWire(
  pts: Vec2[],
  snapAt: (p: Vec2) => SnapResult,
  grid: number,
  scale: number,
): { points: Vec2[]; from: TerminalRef | null; to: TerminalRef | null } {
  const start = snapAt(pts[0]);
  const end = snapAt(pts[pts.length - 1]);
  let { segs } = segments(pts, scale);
  if (!segs.length) {
    const last = pts[pts.length - 1];
    segs = [{ to: last, horizontal: Math.abs(last.x - pts[0].x) >= Math.abs(last.y - pts[0].y) }];
  }
  const path: Vec2[] = [start.pos];
  let cur = start.pos;
  for (let k = 0; k < segs.length - 1; k++) {
    const t = { x: snap(segs[k].to.x, grid), y: snap(segs[k].to.y, grid) };
    cur = segs[k].horizontal ? { x: t.x, y: cur.y } : { x: cur.x, y: t.y };
    path.push(cur);
  }
  // Sista delen: kom in mot slutpunkten i samma riktning som användaren ritade.
  path.push(...orthoRoute(cur, end.pos, !segs[segs.length - 1].horizontal));
  return { points: simplify(path), from: start.ref, to: end.ref };
}

// ---------------------------------------------------------------- Radering

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Längd av en axelparallell sträcka som ligger inuti rektangeln. */
function clippedLength(a: Vec2, b: Vec2, r: Rect): number {
  if (a.y === b.y) {
    if (a.y < r.y || a.y > r.y + r.h) return 0;
    return Math.max(0, Math.min(Math.max(a.x, b.x), r.x + r.w) - Math.max(Math.min(a.x, b.x), r.x));
  }
  if (a.x < r.x || a.x > r.x + r.w) return 0;
  return Math.max(0, Math.min(Math.max(a.y, b.y), r.y + r.h) - Math.max(Math.min(a.y, b.y), r.y));
}

/**
 * Objekt som träffas av ett raderingsdrag.
 *  - 'area': klotter – symboler som täcks till minst 30 %, ledare med ≥15 enheter inuti
 *  - 'path': pennans suddgummi – allt som dragets punkter passerar nära
 * Låsta och dolda lager lämnas orörda.
 */
export function findHits(
  project: Project,
  stroke: Vec2[],
  mode: 'area' | 'path',
  scale: number,
): { componentIds: string[]; wireIds: string[] } {
  const layer = (id: string) => project.layers.find((l) => l.id === id);
  const editable = (id: string) => layer(id)?.visible !== false && !layer(id)?.locked;
  const area = boundsOfPoints(stroke);
  const tol = 8 / scale;

  const componentIds = editable('symbols')
    ? project.components
        .filter((c) => {
          const b = componentBounds(c);
          if (mode === 'area') return overlapArea(b, area) >= 0.3 * Math.max(b.w * b.h, 1);
          return stroke.some((p) => distToRect(p, b) <= tol);
        })
        .map((c) => c.id)
    : [];

  const wireIds = editable('wiring')
    ? project.wires
        .filter((w) => {
          const pts = toVec(w.points);
          for (let i = 1; i < pts.length; i++) {
            if (mode === 'area' && clippedLength(pts[i - 1], pts[i], area) >= 15) return true;
            if (mode === 'path' && stroke.some((p) => distToSegment(p, pts[i - 1], pts[i]) <= tol)) return true;
          }
          return false;
        })
        .map((w) => w.id)
    : [];

  return { componentIds, wireIds };
}
