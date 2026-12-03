import { create } from 'zustand';
import { contentBounds, reattachWires } from '../model/geometry';
import { createEmptyProject, nextDesignation, parseProject, uid } from '../model/project';
import type {
  BackgroundImage,
  ComponentInstance,
  ComponentProps,
  ConductorKind,
  Layer,
  LayerId,
  Project,
  Rotation,
  Vec2,
  Wire,
} from '../model/types';
import { SYMBOLS } from '../symbols/library';

export type Tool = 'select' | 'wire' | 'pan' | 'pen' | 'erase';
export type Selection = { kind: 'component' | 'wire'; id: string } | null;
export interface Viewport {
  x: number;
  y: number;
  scale: number;
}

const HISTORY_LIMIT = 200;
const STORAGE_KEY = 'elskiss-cad:autosave';
export const MIN_SCALE = 0.1;
export const MAX_SCALE = 8;

interface EditorState {
  project: Project;
  past: Project[];
  future: Project[];
  selection: Selection;
  tool: Tool;
  conductor: ConductorKind;
  viewport: Viewport;
  canvasSize: { width: number; height: number };
  cursor: Vec2;

  /** Sparar nuvarande projekt i historiken (anropas före en ändring). */
  commit(): void;
  undo(): void;
  redo(): void;

  setTool(tool: Tool): void;
  setConductor(c: ConductorKind): void;
  setViewport(v: Viewport): void;
  setCanvasSize(size: { width: number; height: number }): void;
  setCursor(p: Vec2): void;
  select(sel: Selection): void;
  zoomToFit(): void;

  newProject(): void;
  loadProject(p: Project): void;
  renameProject(name: string): void;

  addComponent(type: string, pos: Vec2, rotation?: Rotation): string | null;
  /** Byter symboltyp på en placerad komponent (t.ex. efter korrigerad igenkänning). */
  changeComponentType(id: string, type: string, rotation: Rotation, pos: Vec2): void;
  /** Tar bort flera objekt i ett ångra-steg (radering med penna). */
  deleteObjects(componentIds: string[], wireIds: string[]): void;
  /** Flyttar utan historikpost (anropa commit() vid dragstart). */
  moveComponent(id: string, x: number, y: number): void;
  setComponentProps(id: string, props: Partial<ComponentProps>): void;
  rotateSelected(): void;
  mirrorSelected(): void;
  deleteSelected(): void;

  addWire(w: Pick<Wire, 'points' | 'from' | 'to' | 'conductor'>): string;
  setWire(id: string, patch: Partial<Omit<Wire, 'id'>>, record?: boolean): void;

  setLayer(id: LayerId, patch: Partial<Omit<Layer, 'id'>>): void;
  setBackground(bg: BackgroundImage | null, record?: boolean): void;
}

function loadAutosave(): Project {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return parseProject(raw);
  } catch {
    /* trasig autosparning – börja om */
  }
  return createEmptyProject();
}

type S = EditorState;

/** Historikpost om projektet ändrats sedan senaste commit. */
const historyEntry = (s: S): Partial<S> =>
  s.past[s.past.length - 1] === s.project
    ? {}
    : { past: [...s.past.slice(-(HISTORY_LIMIT - 1)), s.project], future: [] };

const apply = (s: S, fn: (p: Project) => Project, record: boolean): Partial<S> => {
  const project = fn(s.project);
  if (project === s.project) return {};
  return record ? { ...historyEntry(s), project } : { project };
};

const updateComponent = (
  p: Project,
  id: string,
  fn: (c: ComponentInstance) => ComponentInstance,
  reattach: boolean,
): Project => {
  const components = p.components.map((c) => (c.id === id ? fn(c) : c));
  return { ...p, components, wires: reattach ? reattachWires(components, p.wires, id) : p.wires };
};

export const useEditor = create<EditorState>((set, get) => ({
  project: loadAutosave(),
  past: [],
  future: [],
  selection: null,
  tool: 'pen',
  conductor: 'L',
  viewport: { x: 260, y: 160, scale: 1 },
  canvasSize: { width: 800, height: 600 },
  cursor: { x: 0, y: 0 },

  commit: () => set((s) => historyEntry(s)),

  undo: () =>
    set((s) => {
      const prev = s.past[s.past.length - 1];
      if (!prev) return {};
      return { project: prev, past: s.past.slice(0, -1), future: [s.project, ...s.future] };
    }),

  redo: () =>
    set((s) => {
      const [next, ...rest] = s.future;
      if (!next) return {};
      return { project: next, past: [...s.past, s.project], future: rest };
    }),

  setTool: (tool) => set({ tool }),
  setConductor: (conductor) => set({ conductor }),
  setViewport: (viewport) => set({ viewport }),
  setCanvasSize: (canvasSize) => set({ canvasSize }),
  setCursor: (cursor) => set({ cursor }),
  select: (selection) => set({ selection }),

  zoomToFit: () => {
    const { project, canvasSize } = get();
    const b = contentBounds(project);
    if (!b) {
      set({ viewport: { x: canvasSize.width / 2, y: canvasSize.height / 2, scale: 1 } });
      return;
    }
    const margin = 60;
    const scale = Math.min(
      MAX_SCALE,
      Math.max(
        MIN_SCALE,
        Math.min(canvasSize.width / (b.w + margin * 2), canvasSize.height / (b.h + margin * 2)),
      ),
    );
    set({
      viewport: {
        scale,
        x: canvasSize.width / 2 - (b.x + b.w / 2) * scale,
        y: canvasSize.height / 2 - (b.y + b.h / 2) * scale,
      },
    });
  },

  newProject: () =>
    set((s) => ({ ...historyEntry(s), project: createEmptyProject(), selection: null })),

  loadProject: (project) => set((s) => ({ ...historyEntry(s), project, selection: null })),

  renameProject: (name) => set((s) => apply(s, (p) => ({ ...p, name }), false)),

  addComponent: (type, pos, rotation = 0) => {
    const def = SYMBOLS[type];
    if (!def) return null;
    const id = uid();
    set((s) => ({
      ...apply(
        s,
        (p) => ({
          ...p,
          components: [
            ...p.components,
            {
              id,
              type,
              x: pos.x,
              y: pos.y,
              rotation,
              mirrored: false,
              props: {
                designation: nextDesignation(p.components, def.prefix),
                description: def.defaultProps?.description ?? '',
                group: def.defaultProps?.group ?? '',
                cable: def.defaultProps?.cable ?? '',
              },
            },
          ],
        }),
        true,
      ),
      selection: { kind: 'component', id },
    }));
    return id;
  },

  changeComponentType: (id, type, rotation, pos) => {
    const def = SYMBOLS[type];
    if (!def) return;
    set((s) =>
      apply(
        s,
        (p) => {
          const old = p.components.find((c) => c.id === id);
          if (!old) return p;
          const others = p.components.filter((c) => c.id !== id);
          const samePrefix = SYMBOLS[old.type]?.prefix === def.prefix;
          const components = p.components.map((c) =>
            c.id === id
              ? {
                  ...c,
                  type,
                  rotation,
                  x: pos.x,
                  y: pos.y,
                  props: {
                    ...c.props,
                    designation: samePrefix ? c.props.designation : nextDesignation(others, def.prefix),
                    description: def.defaultProps?.description ?? '',
                  },
                }
              : c,
          );
          // Ledare till anslutningar som inte finns i den nya symbolen kopplas loss.
          const ids = new Set(def.terminals.map((t) => t.id));
          const wires = p.wires.map((w) => ({
            ...w,
            from: w.from?.componentId === id && !ids.has(w.from.terminalId) ? null : w.from,
            to: w.to?.componentId === id && !ids.has(w.to.terminalId) ? null : w.to,
          }));
          return { ...p, components, wires: reattachWires(components, wires, id) };
        },
        true,
      ),
    );
  },

  deleteObjects: (componentIds, wireIds) => {
    if (!componentIds.length && !wireIds.length) return;
    const comps = new Set(componentIds);
    const ws = new Set(wireIds);
    set((s) => ({
      ...apply(
        s,
        (p) => ({
          ...p,
          components: p.components.filter((c) => !comps.has(c.id)),
          wires: p.wires
            .filter((w) => !ws.has(w.id))
            .map((w) => ({
              ...w,
              from: w.from && comps.has(w.from.componentId) ? null : w.from,
              to: w.to && comps.has(w.to.componentId) ? null : w.to,
            })),
        }),
        true,
      ),
      selection: null,
    }));
  },

  moveComponent: (id, x, y) =>
    set((s) => apply(s, (p) => updateComponent(p, id, (c) => ({ ...c, x, y }), true), false)),

  setComponentProps: (id, props) =>
    set((s) =>
      apply(s, (p) => updateComponent(p, id, (c) => ({ ...c, props: { ...c.props, ...props } }), false), false),
    ),

  rotateSelected: () => {
    const sel = get().selection;
    if (sel?.kind !== 'component') return;
    set((s) =>
      apply(
        s,
        (p) => updateComponent(p, sel.id, (c) => ({ ...c, rotation: ((c.rotation + 90) % 360) as Rotation }), true),
        true,
      ),
    );
  },

  mirrorSelected: () => {
    const sel = get().selection;
    if (sel?.kind !== 'component') return;
    set((s) => apply(s, (p) => updateComponent(p, sel.id, (c) => ({ ...c, mirrored: !c.mirrored }), true), true));
  },

  deleteSelected: () => {
    const sel = get().selection;
    if (!sel) return;
    set((s) => ({
      ...apply(
        s,
        (p) =>
          sel.kind === 'wire'
            ? { ...p, wires: p.wires.filter((w) => w.id !== sel.id) }
            : {
                ...p,
                components: p.components.filter((c) => c.id !== sel.id),
                // Ledningar blir kvar men kopplas loss från den borttagna symbolen.
                wires: p.wires.map((w) => ({
                  ...w,
                  from: w.from?.componentId === sel.id ? null : w.from,
                  to: w.to?.componentId === sel.id ? null : w.to,
                })),
              },
        true,
      ),
      selection: null,
    }));
  },

  addWire: (w) => {
    const id = uid();
    set((s) => apply(s, (p) => ({ ...p, wires: [...p.wires, { ...w, id, label: '', cable: '' }] }), true));
    return id;
  },

  setWire: (id, patch, record = false) =>
    set((s) =>
      apply(s, (p) => ({ ...p, wires: p.wires.map((w) => (w.id === id ? { ...w, ...patch } : w)) }), record),
    ),

  setLayer: (id, patch) =>
    set((s) =>
      apply(s, (p) => ({ ...p, layers: p.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }), false),
    ),

  setBackground: (background, record = true) =>
    set((s) => apply(s, (p) => ({ ...p, background }), record)),
}));

// Autosparning till localStorage (debouncad). Stora bakgrundsbilder kan
// överskrida kvoten – då sparas projektet utan bild.
let saveTimer: number | undefined;
useEditor.subscribe((s, prev) => {
  if (s.project === prev.project) return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s.project));
    } catch {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...s.project, background: null }));
      } catch {
        /* ingen plats – hoppa över */
      }
    }
  }, 400);
});

export const getLayer = (p: Project, id: LayerId): Layer =>
  p.layers.find((l) => l.id === id) ?? { id, name: id, visible: true, locked: false };
