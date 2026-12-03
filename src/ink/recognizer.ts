import type { Primitive, Rotation, Vec2 } from '../model/types';
import { SYMBOL_LIST, SYMBOLS } from '../symbols/library';
import { SKETCH_BY_TYPE } from './sketches';

/**
 * Symboligenkänning för handritade skisser med $P Point-Cloud Recognizer
 * (Vatavu, Anthony & Wobbrock 2012). $P behandlar skissen som ett punktmoln,
 * så antal drag och ritordning spelar ingen roll – bra för elsymboler som
 * ritas i flera drag.
 *
 * Mallarna genereras automatiskt från symbolbibliotekets primitiver i fyra
 * rotationer, så varje ny symbol blir igenkänningsbar utan extra arbete.
 * Användarens korrigeringar sparas som extra mallar (inlärning).
 */

interface P {
  x: number;
  y: number;
  /** Dragnummer – punkter i olika drag förbinds inte vid omsampling. */
  id: number;
}

interface Template {
  type: string;
  rotation: Rotation;
  points: P[];
  learned: boolean;
  /** Straff för symboler vars skillnad mot andra bara är text (som inte ritas för hand). */
  penalty?: number;
}

export interface Candidate {
  type: string;
  rotation: Rotation;
  /** 0–1, högre är säkrare. */
  confidence: number;
  learned: boolean;
}

const N = 32;
const ROTATIONS: Rotation[] = [0, 90, 180, 270];
const STORAGE_KEY = 'elskiss-cad:ink-templates';
const MAX_LEARNED = 400;
/** Avståndsfaktor för skissformer (< 1 = föredras). */
const SKETCH_WEIGHT = 0.88;

// ---------------------------------------------------------------- $P-kärna

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

function pathLength(pts: P[]): number {
  let d = 0;
  for (let i = 1; i < pts.length; i++) if (pts[i].id === pts[i - 1].id) d += dist(pts[i - 1], pts[i]);
  return d;
}

function resample(input: P[], n: number): P[] {
  const pts = input.map((p) => ({ ...p }));
  const interval = pathLength(pts) / (n - 1);
  const out: P[] = [{ ...pts[0] }];
  if (interval === 0) return Array.from({ length: n }, () => ({ ...pts[0] }));
  let D = 0;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].id !== pts[i - 1].id) continue;
    const d = dist(pts[i - 1], pts[i]);
    if (D + d >= interval) {
      const t = (interval - D) / d;
      const q = {
        x: pts[i - 1].x + t * (pts[i].x - pts[i - 1].x),
        y: pts[i - 1].y + t * (pts[i].y - pts[i - 1].y),
        id: pts[i].id,
      };
      out.push(q);
      pts.splice(i, 0, q);
      D = 0;
    } else {
      D += d;
    }
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] });
  return out.slice(0, n);
}

function scaleUniform(pts: P[]): P[] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const size = Math.max(maxX - minX, maxY - minY) || 1;
  return pts.map((p) => ({ x: (p.x - minX) / size, y: (p.y - minY) / size, id: p.id }));
}

function translateToOrigin(pts: P[]): P[] {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return pts.map((p) => ({ x: p.x - cx, y: p.y - cy, id: p.id }));
}

function normalize(pts: P[]): P[] {
  return translateToOrigin(scaleUniform(resample(pts, N)));
}

function cloudDistance(a: P[], b: P[], start: number): number {
  const n = a.length;
  const matched = new Array<boolean>(n).fill(false);
  let sum = 0;
  let i = start;
  do {
    let min = Infinity;
    let index = -1;
    for (let j = 0; j < n; j++) {
      if (matched[j]) continue;
      const d = dist(a[i], b[j]);
      if (d < min) {
        min = d;
        index = j;
      }
    }
    matched[index] = true;
    const weight = 1 - ((i - start + n) % n) / n;
    sum += weight * min;
    i = (i + 1) % n;
  } while (i !== start);
  return sum;
}

function greedyCloudMatch(a: P[], b: P[]): number {
  const step = Math.floor(Math.sqrt(a.length));
  let min = Infinity;
  for (let i = 0; i < a.length; i += step) {
    min = Math.min(min, cloudDistance(a, b, i), cloudDistance(b, a, i));
  }
  return min;
}

/** Ordningsoberoende avstånd mellan punktmoln (för symmetrikontroll). */
function chamfer(a: P[], b: P[]): number {
  const one = (x: P[], y: P[]) => x.reduce((sum, p) => sum + Math.min(...y.map((q) => dist(p, q))), 0) / x.length;
  return Math.max(one(a, b), one(b, a));
}

// ---------------------------------------------------------------- Mallar från primitiver

const rad = (d: number) => (d * Math.PI) / 180;

/** Samplar en primitiv till ett eller flera drag (polylinjer). Text ignoreras. */
export function primitiveStrokes(p: Primitive): Vec2[][] {
  switch (p.kind) {
    case 'line': {
      const pts: Vec2[] = [];
      for (let i = 0; i < p.points.length; i += 2) pts.push({ x: p.points[i], y: p.points[i + 1] });
      if (p.closed && pts.length) pts.push(pts[0]);
      return [pts];
    }
    case 'circle':
      // Små prickar (förgreningspunkter, fyllda markeringar) ritas inte för hand.
      if (p.r < 2.5) return [];
      return [
        Array.from({ length: 25 }, (_, i) => ({
          x: p.x + p.r * Math.cos((i / 24) * 2 * Math.PI),
          y: p.y + p.r * Math.sin((i / 24) * 2 * Math.PI),
        })),
      ];
    case 'arc': {
      const steps = Math.max(4, Math.ceil(Math.abs(p.end - p.start) / 15));
      return [
        Array.from({ length: steps + 1 }, (_, i) => {
          const a = rad(p.start + ((p.end - p.start) * i) / steps);
          return { x: p.x + p.r * Math.cos(a), y: p.y + p.r * Math.sin(a) };
        }),
      ];
    }
    case 'rect':
      return [
        [
          { x: p.x, y: p.y },
          { x: p.x + p.w, y: p.y },
          { x: p.x + p.w, y: p.y + p.h },
          { x: p.x, y: p.y + p.h },
          { x: p.x, y: p.y },
        ],
      ];
    case 'text':
      return [];
  }
}

const rotate = (p: Vec2, deg: number): Vec2 => {
  const a = rad(deg);
  return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) };
};

/** Drag (världskoordinater) → $P-punkter. */
function toCloud(strokes: Vec2[][]): P[] {
  return strokes.flatMap((s, id) => s.map((p) => ({ x: p.x, y: p.y, id })));
}

let builtIn: Template[] | null = null;

function builtInTemplates(): Template[] {
  if (builtIn) return builtIn;
  builtIn = [];
  const addShape = (type: string, primitives: Primitive[], penalty: number) => {
    const strokes = primitives.flatMap(primitiveStrokes).filter((s) => s.length > 1);
    if (!strokes.length) return;
    const base = normalize(toCloud(strokes));
    builtIn!.push({ type, rotation: 0, points: base, learned: false, penalty });
    for (const rotation of ROTATIONS.slice(1)) {
      const points = normalize(toCloud(strokes.map((s) => s.map((p) => rotate(p, rotation)))));
      // Rotationssymmetriska symboler (armatur, dosa …) får bara rotation 0.
      if (chamfer(points, base) < 0.06) continue;
      builtIn!.push({ type, rotation, points, learned: false, penalty });
    }
  };
  for (const def of SYMBOL_LIST) {
    // Skissformer (så som man ritar för hand) väger tyngre än IEC-geometrin.
    for (const variant of SKETCH_BY_TYPE[def.type]?.variants ?? []) addShape(def.type, variant, SKETCH_WEIGHT);
    addShape(def.type, def.primitives, 1 + 0.03 * def.primitives.filter((p) => p.kind === 'text').length);
  }
  return builtIn;
}

// ---------------------------------------------------------------- Inlärda mallar

interface StoredTemplate {
  type: string;
  rotation: Rotation;
  points: P[];
}

function loadLearned(): Template[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const list = raw ? (JSON.parse(raw) as StoredTemplate[]) : [];
    return list.filter((t) => SYMBOLS[t.type] && t.points?.length === N).map((t) => ({ ...t, learned: true }));
  } catch {
    return [];
  }
}

let learned: Template[] = loadLearned();

function saveLearned() {
  try {
    const data: StoredTemplate[] = learned.map(({ type, rotation, points }) => ({ type, rotation, points }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* kvot full – inlärningen gäller bara denna session */
  }
}

/** Sparar användarens skiss som mall för vald symbol och rotation. */
export function learnTemplate(strokes: Vec2[][], type: string, rotation: Rotation) {
  learned = [...learned, { type, rotation, points: normalize(toCloud(strokes)), learned: true }].slice(-MAX_LEARNED);
  saveLearned();
}

export const learnedCount = () => learned.length;

export function forgetLearned() {
  learned = [];
  saveLearned();
}

// ---------------------------------------------------------------- Igenkänning

/**
 * Jämför skissen mot alla mallar. Returnerar bästa kandidat per symboltyp,
 * sorterat efter säkerhet. Rotation 0 föredras om den är nästan lika bra
 * (rotationssymmetriska symboler ska inte få slumpmässig vridning).
 */
export function recognize(strokes: Vec2[][], limit = 8): Candidate[] {
  const usable = strokes.filter((s) => s.length > 1);
  if (!usable.length) return [];
  const cloud = normalize(toCloud(usable));

  const perType = new Map<string, { byRot: Map<Rotation, number>; learned: boolean }>();
  for (const t of [...learned, ...builtInTemplates()]) {
    // Inlärda mallar får en liten bonus – de speglar just den här användarens handstil.
    const d = greedyCloudMatch(cloud, t.points) * (t.learned ? 0.9 : (t.penalty ?? 1));
    const entry = perType.get(t.type) ?? { byRot: new Map(), learned: false };
    const prev = entry.byRot.get(t.rotation);
    if (prev === undefined || d < prev) entry.byRot.set(t.rotation, d);
    if (t.learned) entry.learned = true;
    perType.set(t.type, entry);
  }

  const out: Candidate[] = [];
  for (const [type, { byRot, learned: isLearned }] of perType) {
    let best = Infinity;
    let rotation: Rotation = 0;
    for (const [r, d] of byRot) {
      if (d < best) {
        best = d;
        rotation = r;
      }
    }
    const d0 = byRot.get(0);
    if (d0 !== undefined && d0 <= best * 1.1) {
      best = d0;
      rotation = 0;
    }
    out.push({ type, rotation, confidence: Math.max(0, 1 - best / 2), learned: isLearned });
  }
  out.sort((a, b) => b.confidence - a.confidence);
  return out.slice(0, limit);
}
