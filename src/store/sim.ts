import { create } from 'zustand';
import { emptyMemory, simulate, type SimMemory, type SimResult } from '../sim/engine';
import { behaviorOf } from '../sim/behavior';
import { useEditor } from './editor';
import { useUi } from './ui';

/**
 * Simuleringsläge: tid, manuella lägen och senaste resultat. Projektet ändras
 * aldrig av simuleringen – lägena lever bara här och nollställs vid stopp.
 */
interface SimState {
  running: boolean;
  paused: boolean;
  /** Tidsfaktor: 1 = realtid, 60 = en minut per sekund … */
  speed: number;
  /** Simulerad tid i sekunder (dygnets sekund = time mod 86400). */
  time: number;
  dayOfYear: number;
  manual: Record<string, boolean>;
  pressed: Record<string, boolean>;
  memory: SimMemory;
  result: SimResult | null;
  start(): void;
  stop(): void;
  toggle(): void;
  setPaused(paused: boolean): void;
  setSpeed(speed: number): void;
  /** Ställ klockan (sekunder efter midnatt). */
  setClock(seconds: number): void;
  /** Klick/tryck på en apparat i simuleringen. */
  press(id: string): void;
  release(id: string): void;
  reset(): void;
  recompute(): void;
}

const nowClock = () => {
  const d = new Date();
  return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
};

const dayOfYear = () => {
  const d = new Date();
  return Math.floor((d.getTime() - new Date(d.getFullYear(), 0, 0).getTime()) / 86400000);
};

let timer: number | undefined;
let unsubscribe: (() => void) | undefined;

export const useSim = create<SimState>((set, get) => ({
  running: false,
  paused: false,
  speed: 1,
  time: nowClock(),
  dayOfYear: dayOfYear(),
  manual: {},
  pressed: {},
  memory: emptyMemory(),
  result: null,

  start: () => {
    if (get().running) return;
    const ed = useEditor.getState();
    ed.setTool('select');
    ed.select(null);
    set({ running: true, paused: false, manual: {}, pressed: {}, memory: emptyMemory(), time: nowClock(), dayOfYear: dayOfYear() });
    get().recompute();
    const r = get().result;
    if (r && !r.hasSource)
      useUi.getState().toast('Ingen matning hittad', 'Lägg till ett batteri eller en fri ledningsände märkt L1 (fas) och N.');
    unsubscribe = useEditor.subscribe((s, p) => {
      if (s.project !== p.project) get().recompute();
    });
    let last = performance.now();
    timer = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      const s = get();
      if (!s.paused) set({ time: s.time + dt * s.speed });
      get().recompute();
    }, 100);
  },

  stop: () => {
    window.clearInterval(timer);
    unsubscribe?.();
    unsubscribe = undefined;
    set({ running: false, result: null, manual: {}, pressed: {}, memory: emptyMemory() });
  },

  toggle: () => (get().running ? get().stop() : get().start()),
  setPaused: (paused) => set({ paused }),
  setSpeed: (speed) => set({ speed }),

  setClock: (seconds) => {
    const t = get().time;
    const day = Math.floor(t / 86400) * 86400;
    set({ time: day + seconds });
    get().recompute();
  },

  press: (id) => {
    const s = get();
    const comp = useEditor.getState().project.components.find((c) => c.id === id);
    const b = comp && behaviorOf(comp.type);
    const state = s.result?.comps[id];
    if (!b || !state?.interactive) return;
    if (state.tripped) {
      // Återställ utlöst skydd.
      const tripped = { ...s.memory.tripped };
      delete tripped[id];
      set({ memory: { ...s.memory, tripped }, manual: { ...s.manual, [id]: true } });
    } else if (state.interactive === 'momentary') {
      set({ pressed: { ...s.pressed, [id]: true } });
    } else if (b.kind === 'module') {
      if (b.module === 'stair') set({ memory: { ...s.memory, stairUntil: { ...s.memory.stairUntil, [id]: s.time + 180 } } });
      else {
        const cur = s.memory.latch[id] ?? b.module === 'toggle';
        set({ memory: { ...s.memory, latch: { ...s.memory.latch, [id]: !cur } } });
      }
    } else {
      const cur = s.manual[id] ?? (b.kind === 'protect' ? true : (b.defaultOn ?? false));
      set({ manual: { ...s.manual, [id]: !cur } });
    }
    get().recompute();
  },

  release: (id) => {
    const s = get();
    if (!s.pressed[id]) return;
    const pressed = { ...s.pressed };
    delete pressed[id];
    set({ pressed });
    get().recompute();
  },

  reset: () => {
    set({ manual: {}, pressed: {}, memory: emptyMemory() });
    get().recompute();
  },

  recompute: () => {
    const s = get();
    if (!s.running) return;
    const out = simulate(
      useEditor.getState().project,
      { manual: s.manual, pressed: s.pressed, time: s.time, dayOfYear: s.dayOfYear },
      s.memory,
    );
    set({ result: out.result, memory: out.memory });
    for (const e of out.events) useUi.getState().toast(e.title, e.detail);
  },
}));
