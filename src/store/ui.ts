import { create } from 'zustand';

/**
 * UI-tillstånd som inte hör till projektet (sparas inte i projektfilen):
 * pennans inställningar, rutnät, notiser och begäran om exempeluppspelning.
 */
export interface Toast {
  id: number;
  title: string;
  detail?: string;
}

interface UiState {
  /** Omvandla skiss automatiskt när man slutat rita. */
  autoConvert: boolean;
  /** Väntetid (ms) efter sista draget innan skissen omvandlas. */
  convertDelay: number;
  showGrid: boolean;
  /** Visa anslutningarnas beteckningar (L, N, A1, 11 …) på symbolerna. */
  showTerminalLabels: boolean;
  toasts: Toast[];
  /** Id för exempel som ska spelas upp på ritytan. */
  exampleRequest: string | null;
  /** Öppen utdragslåda på mobil (paletten eller panelen). */
  drawer: 'palette' | 'inspector' | null;
  setDrawer(drawer: UiState['drawer']): void;
  set(patch: Partial<Pick<UiState, 'autoConvert' | 'convertDelay' | 'showGrid' | 'showTerminalLabels'>>): void;
  toast(title: string, detail?: string): void;
  dismissToast(id: number): void;
  playExample(id: string | null): void;
}

const KEY = 'elskiss-cad:ui';
const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<UiState>;
  } catch {
    return {};
  }
})();

let nextToast = 1;

export const useUi = create<UiState>((set, get) => ({
  autoConvert: saved.autoConvert ?? true,
  convertDelay: saved.convertDelay ?? 650,
  showGrid: saved.showGrid ?? true,
  showTerminalLabels: saved.showTerminalLabels ?? true,
  toasts: [],
  exampleRequest: null,
  drawer: null,
  setDrawer: (drawer) => set({ drawer }),
  set: (patch) => {
    set(patch);
    const { autoConvert, convertDelay, showGrid, showTerminalLabels } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ autoConvert, convertDelay, showGrid, showTerminalLabels }));
    } catch {
      /* ignorera */
    }
  },
  toast: (title, detail) => {
    const id = nextToast++;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, title, detail }] }));
    window.setTimeout(() => get().dismissToast(id), 3200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  playExample: (id) => set({ exampleRequest: id, drawer: null }),
}));
