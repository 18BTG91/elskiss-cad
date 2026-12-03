import { terminalWorld } from '../model/geometry';
import type { ComponentInstance, Project } from '../model/types';
import { SYMBOLS } from '../symbols/library';
import { behaviorOf, type Behavior } from './behavior';

/**
 * Logisk kretssimulering: ledningar och slutna kontakter bildar noder (nät);
 * källor märker nät som fas (med fasbeteckning) eller återledare (N/−).
 * En last "går" när ena sidan är fas och andra återledare (eller två olika faser).
 * Spolar och moduler påverkar kontakter, så lösningen itereras tills den är stabil.
 * Föregående läge används som startgissning – det ger självhållning (hysteres).
 */

export interface SimInputs {
  /** Manuella lägen (true = till/påverkad). Saknas → apparatens utgångsläge. */
  manual: Record<string, boolean>;
  /** Tryckknappar som hålls nere just nu. */
  pressed: Record<string, boolean>;
  /** Simulerad tid i sekunder (monotont växande). */
  time: number;
  /** Dag på året (1–366) för solens upp- och nedgång. */
  dayOfYear: number;
}

export interface SimMemory {
  tripped: Record<string, boolean>;
  latch: Record<string, boolean>;
  lastS: Record<string, boolean>;
  coil: Record<string, boolean>;
  modOut: Record<string, boolean>;
  since: Record<string, number>;
  offAt: Record<string, number>;
  stairUntil: Record<string, number>;
  short: boolean;
}

export const emptyMemory = (): SimMemory => ({
  tripped: {},
  latch: {},
  lastS: {},
  coil: {},
  modOut: {},
  since: {},
  offAt: {},
  stairUntil: {},
  short: false,
});

export type Tone = 'on' | 'off' | 'warn' | 'fault';
export type WireState = 'hot' | 'ret' | 'short' | 'idle';

export interface CompState {
  status: string;
  tone: Tone;
  /** Lasten går / spolen drar / modulens utgång är till. */
  on: boolean;
  /** Hur apparaten manövreras i simuleringen. */
  interactive: 'toggle' | 'momentary' | null;
  tripped?: boolean;
}

export interface SimResult {
  comps: Record<string, CompState>;
  wires: Record<string, { state: WireState; flow: boolean }>;
  hasSource: boolean;
  short: boolean;
  unstable: boolean;
  sun: { rise: number; set: number };
}

export interface SimOutput {
  result: SimResult;
  memory: SimMemory;
  events: { title: string; detail?: string }[];
}

// ---------------------------------------------------------------- Hjälpare

const DAY = 86400;

/** Sol upp/ned (sekunder efter midnatt, lokal tid) – NOAA-approximation. Standard: Stockholm. */
export function sunTimes(dayOfYear: number, lat = 59.33, lon = 18.07, tzHours = -new Date().getTimezoneOffset() / 60) {
  const rad = Math.PI / 180;
  const decl = 23.44 * Math.sin(((2 * Math.PI) / 365) * (dayOfYear - 81)) * rad;
  const b = ((2 * Math.PI) / 364) * (dayOfYear - 81);
  const eqTime = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b); // minuter
  const noon = 12 * 3600 + (tzHours * 15 - lon) * 240 - eqTime * 60;
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  if (cosH >= 1) return { rise: noon, set: noon }; // polarnatt
  if (cosH <= -1) return { rise: 0, set: DAY }; // midnattssol
  const half = (Math.acos(cosH) / rad) * 240;
  return { rise: noon - half, set: noon + half };
}

export const clockOf = (t: number) => ((t % DAY) + DAY) % DAY;

export const fmtClock = (s: number) => {
  const m = Math.floor(clockOf(s) / 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** "06–22", "6:30-23" … i beskrivningen; annars 06:00–22:00. */
function schedule(c: ComponentInstance): [number, number] {
  const m = /(\d{1,2})(?:[:.](\d{2}))?\s*[-–]\s*(\d{1,2})(?:[:.](\d{2}))?/.exec(c.props.description);
  if (!m) return [6 * 3600, 22 * 3600];
  return [Number(m[1]) * 3600 + Number(m[2] ?? 0) * 60, Number(m[3]) * 3600 + Number(m[4] ?? 0) * 60];
}

/** Fördröjning i sekunder ur beskrivningen ("5 s", "2 min"); annars `fallback`. */
function seconds(c: ComponentInstance, fallback: number): number {
  const m = /(\d+(?:[.,]\d+)?)\s*(s|sek|min|m)\b/i.exec(c.props.description);
  if (!m) return fallback;
  const v = Number(m[1].replace(',', '.'));
  return m[2].toLowerCase().startsWith('m') ? v * 60 : v;
}

const inWindow = (clock: number, [a, b]: [number, number]) => (a <= b ? clock >= a && clock < b : clock >= a || clock < b);

const onSegment = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const cross = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  if (Math.abs(cross) > 0.5 * Math.hypot(bx - ax, by - ay)) return false;
  return px >= Math.min(ax, bx) - 0.5 && px <= Math.max(ax, bx) + 0.5 && py >= Math.min(ay, by) - 0.5 && py <= Math.max(ay, by) + 0.5;
};

const PHASE_LABEL = /^L([123])?$/i;

// ---------------------------------------------------------------- Topologi (oberoende av lägen)

interface Part {
  c: ComponentInstance;
  b: Behavior;
  node: (terminal: string) => number;
}

interface Topology {
  size: number;
  base: Int32Array;
  parts: Part[];
  wireNode: Map<string, number>;
  hot: { node: number; phase: string }[];
  ret: number[];
  /** Spole per beteckning – kontakter med samma beteckning följer den. */
  coilByDesignation: Map<string, string>;
}

function find(parent: Int32Array, i: number): number {
  while (parent[i] !== i) {
    parent[i] = parent[parent[i]];
    i = parent[i];
  }
  return i;
}

function union(parent: Int32Array, a: number, b: number) {
  const ra = find(parent, a);
  const rb = find(parent, b);
  if (ra !== rb) parent[ra] = rb;
}

function buildTopology(project: Project): Topology {
  const index = new Map<string, number>();
  const id = (key: string) => {
    let i = index.get(key);
    if (i === undefined) {
      i = index.size;
      index.set(key, i);
    }
    return i;
  };
  const termKey = (cid: string, t: string) => `${cid}:${t}`;

  const parts: Part[] = [];
  const at = new Map<string, number[]>(); // koordinat → anslutningsnoder
  const coord = (x: number, y: number) => `${Math.round(x)},${Math.round(y)}`;
  for (const c of project.components) {
    const def = SYMBOLS[c.type];
    if (!def) continue;
    for (const t of def.terminals) {
      const n = id(termKey(c.id, t.id));
      const p = terminalWorld(c, t.id);
      if (p) at.set(coord(p.x, p.y), [...(at.get(coord(p.x, p.y)) ?? []), n]);
    }
    const b = behaviorOf(c.type);
    if (b) parts.push({ c, b, node: (t) => id(termKey(c.id, t)) });
  }

  const edges: [number, number][] = [];
  const wireNode = new Map<string, number>();
  for (const w of project.wires) wireNode.set(w.id, id(`w:${w.id}`));

  const hot: Topology['hot'] = [];
  const ret: number[] = [];

  for (const w of project.wires) {
    const wn = wireNode.get(w.id)!;
    const n = w.points.length;
    const ends: [number, number, typeof w.from][] = [
      [w.points[0], w.points[1], w.from],
      [w.points[n - 2], w.points[n - 1], w.to],
    ];
    let dangling = false;
    for (const [x, y, ref] of ends) {
      if (ref) {
        edges.push([wn, id(termKey(ref.componentId, ref.terminalId))]);
        continue;
      }
      let joined = false;
      for (const tn of at.get(coord(x, y)) ?? []) {
        edges.push([wn, tn]);
        joined = true;
      }
      // T-koppling: änden ligger på en annan ledning.
      for (const o of project.wires) {
        if (o.id === w.id) continue;
        for (let i = 0; i + 3 < o.points.length; i += 2) {
          if (onSegment(x, y, o.points[i], o.points[i + 1], o.points[i + 2], o.points[i + 3])) {
            edges.push([wn, wireNode.get(o.id)!]);
            joined = true;
            break;
          }
        }
      }
      if (!joined) dangling = true;
    }
    // Fri ledningsände = matning: märkning L1/L2/L3/N, annars ledarens typ.
    if (dangling) {
      const lbl = w.label.trim();
      const ph = PHASE_LABEL.exec(lbl);
      if (ph) hot.push({ node: wn, phase: `L${ph[1] ?? '1'}` });
      else if (/^N$/i.test(lbl)) ret.push(wn);
      else if (!lbl && w.conductor === 'L') hot.push({ node: wn, phase: 'L1' });
      else if (!lbl && w.conductor === 'N') ret.push(wn);
    }
  }

  const coilByDesignation = new Map<string, string>();
  for (const p of parts) {
    if (p.b.source) {
      p.b.source.hot.forEach((t, i) =>
        hot.push({ node: p.node(t), phase: p.b.source!.phase === '3' ? `L${i + 1}` : p.b.source!.phase }),
      );
      for (const t of p.b.source.ret) ret.push(p.node(t));
    }
    if (p.b.kind === 'coil') {
      const d = p.c.props.designation.trim();
      if (d && !coilByDesignation.has(d)) coilByDesignation.set(d, p.c.id);
    }
    if (p.b.kind === 'busbar') {
      const ts = SYMBOLS[p.c.type].terminals;
      for (let i = 1; i < ts.length; i++) edges.push([p.node(ts[0].id), p.node(ts[i].id)]);
    }
  }

  const size = index.size;
  const base = new Int32Array(size);
  for (let i = 0; i < size; i++) base[i] = i;
  for (const [a, b] of edges) union(base, a, b);
  return { size, base, parts, wireNode, hot, ret, coilByDesignation };
}

// ---------------------------------------------------------------- Lösning för givna lägen

interface Net {
  root(n: number): number;
  phases(n: number): Set<string> | undefined;
  isHot(n: number): boolean;
  isRet(n: number): boolean;
  /** Noden saknar förbindelse med något annat. */
  isolated(n: number): boolean;
  shortRoots: Set<number>;
}

function solveNets(topo: Topology, closedPairs: [number, number][]): Net {
  const parent = topo.base.slice();
  for (const [a, b] of closedPairs) union(parent, a, b);
  const count = new Map<number, number>();
  for (let i = 0; i < topo.size; i++) {
    const r = find(parent, i);
    count.set(r, (count.get(r) ?? 0) + 1);
  }
  const phases = new Map<number, Set<string>>();
  for (const h of topo.hot) {
    const r = find(parent, h.node);
    if (!phases.has(r)) phases.set(r, new Set());
    phases.get(r)!.add(h.phase);
  }
  const ret = new Set(topo.ret.map((n) => find(parent, n)));
  const shortRoots = new Set<number>();
  for (const [r, ph] of phases) if (ph.size > 1 || ret.has(r)) shortRoots.add(r);
  return {
    root: (n) => find(parent, n),
    phases: (n) => phases.get(find(parent, n)),
    isHot: (n) => phases.has(find(parent, n)),
    isRet: (n) => ret.has(find(parent, n)),
    isolated: (n) => count.get(find(parent, n)) === 1,
    shortRoots,
  };
}

/** Två noder har spänning mellan sig: fas–återledare eller två olika faser. */
function powered(net: Net, a: number, b: number): boolean {
  if ((net.isHot(a) && net.isRet(b)) || (net.isRet(a) && net.isHot(b))) return true;
  const pa = net.phases(a);
  const pb = net.phases(b);
  if (!pa || !pb) return false;
  for (const p of pa) for (const q of pb) if (p !== q) return true;
  return false;
}

interface State {
  coil: Record<string, boolean>;
  modOut: Record<string, boolean>;
}

class Solver {
  constructor(
    private topo: Topology,
    private inputs: SimInputs,
    private mem: SimMemory,
    private sun: { rise: number; set: number },
  ) {}

  private manualOn(p: Part): boolean {
    if (p.b.manual === 'momentary') return !!this.inputs.pressed[p.c.id];
    return this.inputs.manual[p.c.id] ?? p.b.defaultOn ?? false;
  }

  /** Spolapparatens kontaktläge (med tidsfördröjning). */
  coilActuated(p: Part, coilOn: boolean): boolean {
    const t = this.inputs.time;
    const was = !!this.mem.coil[p.c.id];
    if (p.b.delay === 'on') {
      if (!coilOn) return false;
      const since = was ? (this.mem.since[p.c.id] ?? t) : t;
      return t - since >= seconds(p.c, 3);
    }
    if (p.b.delay === 'off') {
      if (coilOn) return true;
      if (was) return seconds(p.c, 3) > 0;
      const off = this.mem.offAt[p.c.id];
      return off !== undefined && t - off < seconds(p.c, 3);
    }
    return coilOn;
  }

  /** Påverkad (till/dragen/intryckt) för brytare, kontakter och spolapparater. */
  actuated(p: Part, st: State): boolean {
    switch (p.b.kind) {
      case 'coil':
        return this.coilActuated(p, !!st.coil[p.c.id]);
      case 'contact': {
        const coilId = this.topo.coilByDesignation.get(p.c.props.designation.trim());
        const drv = coilId && this.topo.parts.find((q) => q.c.id === coilId);
        return drv ? this.coilActuated(drv, !!st.coil[drv.c.id]) : this.manualOn(p);
      }
      case 'breaker':
        return this.manualOn(p) && !this.mem.tripped[p.c.id];
      case 'protect':
        return (this.inputs.manual[p.c.id] ?? true) && !this.mem.tripped[p.c.id];
      default:
        return this.manualOn(p);
    }
  }

  moduleLogic(p: Part): boolean {
    const clock = clockOf(this.inputs.time);
    switch (p.b.module) {
      case 'time':
        return inWindow(clock, schedule(p.c));
      case 'astro':
        return clock < this.sun.rise || clock >= this.sun.set;
      case 'toggle':
        return this.mem.latch[p.c.id] ?? true;
      case 'impulse':
        return this.mem.latch[p.c.id] ?? false;
      case 'stair':
        return this.inputs.time < (this.mem.stairUntil[p.c.id] ?? -Infinity);
      default:
        return true;
    }
  }

  closures(st: State): [number, number][] {
    const out: [number, number][] = [];
    const add = (p: Part, list: [string, string][] | undefined) => {
      for (const [a, b] of list ?? []) out.push([p.node(a), p.node(b)]);
    };
    for (const p of this.topo.parts) {
      const b = p.b;
      if (b.kind === 'conductor') add(p, b.always);
      else if (b.kind === 'protect') {
        if (this.actuated(p, st)) add(p, b.always);
      } else if (b.kind === 'module') {
        if (st.modOut[p.c.id]) for (const o of b.outputs ?? []) out.push([p.node('L'), p.node(o)]);
      } else if (b.pairs || b.nc) {
        const on = this.actuated(p, st);
        add(p, on ? b.pairs : b.nc);
      }
    }
    return out;
  }

  modulePowered(p: Part, net: Net) {
    const n = p.node('N');
    return net.isHot(p.node('L')) && (net.isRet(n) || net.isolated(n) || powered(net, p.node('L'), n));
  }

  /** Itererar spolar och moduler till ett stabilt läge. */
  converge(): { st: State; net: Net; unstable: boolean } {
    let st: State = { coil: { ...this.mem.coil }, modOut: { ...this.mem.modOut } };
    for (let iter = 0; iter < 24; iter++) {
      const net = solveNets(this.topo, this.closures(st));
      const next: State = { coil: {}, modOut: {} };
      let changed = false;
      for (const p of this.topo.parts) {
        if (p.b.coil) {
          next.coil[p.c.id] = powered(net, p.node(p.b.coil[0]), p.node(p.b.coil[1]));
          changed ||= next.coil[p.c.id] !== !!st.coil[p.c.id];
        } else if (p.b.kind === 'module') {
          next.modOut[p.c.id] = this.modulePowered(p, net) && this.moduleLogic(p);
          changed ||= next.modOut[p.c.id] !== !!st.modOut[p.c.id];
        }
      }
      if (!changed) return { st, net, unstable: false };
      st = next;
    }
    return { st, net: solveNets(this.topo, this.closures(st)), unstable: true };
  }
}

// ---------------------------------------------------------------- Simulera ett steg

export function simulate(project: Project, inputs: SimInputs, prev: SimMemory): SimOutput {
  const topo = buildTopology(project);
  const sun = sunTimes(inputs.dayOfYear);
  const mem: SimMemory = {
    ...prev,
    tripped: { ...prev.tripped },
    latch: { ...prev.latch },
    lastS: { ...prev.lastS },
    stairUntil: { ...prev.stairUntil },
  };
  const events: SimOutput['events'] = [];
  const t = inputs.time;
  const name = (c: ComponentInstance) => `${c.props.designation || SYMBOLS[c.type]?.name}`;

  let solver = new Solver(topo, inputs, mem, sun);
  let res = solver.converge();

  // Pulser på S-ingångar (tryckknapp till Plejd, impulsrelä, trappautomat).
  for (let round = 0; round < 4; round++) {
    let pulsed = false;
    for (const p of topo.parts) {
      if (p.b.kind !== 'module' || !SYMBOLS[p.c.type].terminals.some((x) => x.id === 'S')) continue;
      const s = res.net.isHot(p.node('S'));
      if (s && !mem.lastS[p.c.id]) {
        pulsed = true;
        if (p.b.module === 'stair') mem.stairUntil[p.c.id] = t + seconds(p.c, 180);
        else mem.latch[p.c.id] = !solver.moduleLogic(p);
      }
      mem.lastS[p.c.id] = s;
    }
    if (!pulsed) break;
    solver = new Solver(topo, inputs, mem, sun);
    res = solver.converge();
  }

  // Kortslutning: lös ut närmaste skydd som tar bort den.
  for (let attempt = 0; attempt < 4 && res.net.shortRoots.size > 0; attempt++) {
    const touches = (p: Part) =>
      SYMBOLS[p.c.type].terminals.some((x) => res.net.shortRoots.has(res.net.root(p.node(x.id))));
    const candidates = topo.parts
      .filter((p) => p.b.trips && !mem.tripped[p.c.id] && solver.actuated(p, res.st))
      .sort((a, b) => Number(touches(b)) - Number(touches(a)));
    let fixed = false;
    for (const p of candidates) {
      const trial: SimMemory = { ...mem, tripped: { ...mem.tripped, [p.c.id]: true } };
      const s2 = new Solver(topo, inputs, trial, sun);
      const r2 = s2.converge();
      if (r2.net.shortRoots.size < res.net.shortRoots.size) {
        mem.tripped[p.c.id] = true;
        events.push({ title: `${name(p.c)} löste ut`, detail: 'Kortslutning – åtgärda felet och klicka på skyddet för att återställa.' });
        solver = s2;
        res = r2;
        fixed = true;
        break;
      }
    }
    if (!fixed) break;
  }
  const short = res.net.shortRoots.size > 0;
  if (short && !prev.short) events.push({ title: 'Kortslutning!', detail: 'Fas och nolla möts utan last – och inget skydd kan lösa ut.' });
  if (res.unstable) events.push({ title: 'Kretsen självsvänger', detail: 'Ett relä bryter sin egen spole.' });

  // ------------------------------------------------------------ Resultat
  const { st, net } = res;
  const comps: SimResult['comps'] = {};
  const flowRoots = new Set<number>();
  const flowThrough = (...nodes: number[]) => nodes.forEach((n) => flowRoots.add(net.root(n)));

  for (const p of topo.parts) {
    const b = p.b;
    const id = p.c.id;
    const tripped = !!mem.tripped[id];
    let cs: CompState;
    switch (b.kind) {
      case 'load': {
        const [a, z] = b.load!;
        const on = powered(net, p.node(a), p.node(z));
        if (on) flowThrough(p.node(a), p.node(z));
        const dc = net.phases(p.node(a))?.has('DC') || net.phases(p.node(z))?.has('DC');
        const words: Record<string, [string, string]> = {
          light: ['TÄND', 'SLÄCKT'],
          heat: ['VÄRMER', 'KALL'],
          sound: ['LJUDER', 'TYST'],
          motor: ['GÅR', 'STILLA'],
          meter: [dc ? 'DC' : '230 V', '0 V'],
          device: ['LADDAR', 'AV'],
        };
        const [w1, w0] = words[b.look ?? 'device'];
        cs = { status: on ? w1 : w0, tone: on ? 'on' : 'off', on, interactive: null };
        break;
      }
      case 'motor3': {
        const ph = new Set(b.phases!.flatMap((x) => [...(net.phases(p.node(x)) ?? [])]));
        const some = b.phases!.some((x) => net.isHot(p.node(x)));
        const on = ph.size >= 3;
        if (on) flowThrough(...b.phases!.map((x) => p.node(x)));
        cs = on
          ? { status: 'GÅR', tone: 'on', on, interactive: null }
          : { status: some ? 'FASBORTFALL' : 'STILLA', tone: some ? 'warn' : 'off', on: false, interactive: null };
        break;
      }
      case 'coil': {
        const coilOn = !!st.coil[id];
        if (coilOn) flowThrough(p.node(b.coil![0]), p.node(b.coil![1]));
        const act = solver.actuated(p, st);
        let status = act ? 'DRAR' : 'SLÄPPT';
        if (b.delay === 'on' && coilOn && !act) {
          const left = seconds(p.c, 3) - (t - (mem.coil[id] ? (mem.since[id] ?? t) : t));
          status = `VÄNTAR ${Math.max(0, left).toFixed(1)} s`;
        }
        if (b.delay === 'off' && !coilOn && act) status = 'FRÅNSLAG …';
        cs = { status, tone: act ? 'on' : coilOn ? 'warn' : 'off', on: act, interactive: null };
        break;
      }
      case 'contact':
      case 'switch': {
        const act = solver.actuated(p, st);
        const closed = act ? !!b.pairs : !!b.nc;
        const driven = b.kind === 'contact' && topo.coilByDesignation.has(p.c.props.designation.trim());
        const status = b.manual === 'momentary' && act ? 'INTRYCKT' : closed ? 'SLUTEN' : 'BRUTEN';
        cs = { status, tone: closed ? 'on' : 'off', on: act, interactive: driven ? null : (b.manual ?? 'toggle') };
        break;
      }
      case 'breaker':
      case 'protect': {
        const act = solver.actuated(p, st);
        const status = tripped ? 'LÖST UT' : act ? (b.kind === 'protect' ? 'HEL' : 'TILL') : b.kind === 'protect' ? 'URTAGEN' : 'FRÅN';
        cs = { status, tone: tripped ? 'fault' : act ? 'on' : 'off', on: act, interactive: 'toggle', tripped };
        break;
      }
      case 'module': {
        const pw = solver.modulePowered(p, net);
        const out = !!st.modOut[id];
        if (pw) flowThrough(p.node('L'));
        let status = !pw ? 'OMATAD' : out ? 'UT TILL' : 'UT FRÅN';
        if (pw && b.module === 'astro') status += out ? ' · mörkt' : ' · ljust';
        if (pw && b.module === 'stair' && out) status += ` · ${Math.ceil((mem.stairUntil[id] ?? t) - t)} s`;
        const clickable = b.module === 'toggle' || b.module === 'impulse' || b.module === 'stair';
        cs = { status, tone: out ? 'on' : pw ? 'off' : 'warn', on: out, interactive: clickable ? 'toggle' : null };
        break;
      }
      case 'source':
        cs = { status: 'MATAR', tone: 'on', on: true, interactive: null };
        break;
      default:
        continue;
    }
    comps[id] = cs;
  }

  const wires: SimResult['wires'] = {};
  for (const w of project.wires) {
    const n = topo.wireNode.get(w.id)!;
    const r = net.root(n);
    const state: WireState = net.shortRoots.has(r) ? 'short' : net.isHot(n) ? 'hot' : net.isRet(n) ? 'ret' : 'idle';
    wires[w.id] = { state, flow: state !== 'idle' && (state === 'short' || flowRoots.has(r)) };
  }

  // Minne till nästa steg: spolars till-/frånslagstid.
  for (const p of topo.parts) {
    if (!p.b.coil) continue;
    const id = p.c.id;
    const now = !!st.coil[id];
    if (now && !prev.coil[id]) mem.since[id] = t;
    if (!now && prev.coil[id]) mem.offAt[id] = t;
  }
  mem.coil = st.coil;
  mem.modOut = st.modOut;
  mem.short = short;

  return {
    result: { comps, wires, hasSource: topo.hot.length > 0, short, unstable: res.unstable, sun },
    memory: mem,
    events,
  };
}
