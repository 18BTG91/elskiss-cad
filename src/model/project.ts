import { SYMBOLS } from '../symbols/library';
import type { ComponentInstance, Layer, Project } from './types';

export const DEFAULT_LAYERS: Layer[] = [
  { id: 'background', name: 'Planritning', visible: true, locked: true },
  { id: 'wiring', name: 'Eldragning', visible: true, locked: false },
  { id: 'symbols', name: 'Symboler', visible: true, locked: false },
  { id: 'text', name: 'Text', visible: true, locked: false },
];

export function createEmptyProject(name = 'Namnlöst projekt'): Project {
  return {
    format: 'elskiss-cad',
    version: 1,
    name,
    gridSize: 20,
    layers: DEFAULT_LAYERS.map((l) => ({ ...l })),
    components: [],
    wires: [],
    background: null,
  };
}

let counter = 0;
export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${(counter++).toString(36)}`;
}

/** Nästa lediga beteckning för ett prefix, t.ex. S1, S2 → "S3". */
export function nextDesignation(components: ComponentInstance[], prefix: string): string {
  const re = new RegExp(`^${prefix}(\\d+)$`);
  let max = 0;
  for (const c of components) {
    const m = re.exec(c.props.designation);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}${max + 1}`;
}

/** Validerar och normaliserar en inläst projektfil. Kastar Error med svensk text. */
export function parseProject(text: string): Project {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Filen är inte giltig JSON.');
  }
  const d = data as Partial<Project> | null;
  if (!d || d.format !== 'elskiss-cad') throw new Error('Filen är inte ett ElSkiss CAD-projekt.');
  if (d.version !== 1) throw new Error(`Filversion ${String(d.version)} stöds inte.`);
  if (!Array.isArray(d.components) || !Array.isArray(d.wires)) {
    throw new Error('Projektfilen saknar komponenter eller ledningar.');
  }
  const base = createEmptyProject(d.name ?? 'Projekt');
  const layers = base.layers.map((l) => ({ ...l, ...(d.layers?.find((x) => x.id === l.id) ?? {}) }));
  const components = d.components.filter((c) => c && SYMBOLS[c.type]);
  const ids = new Set(components.map((c) => c.id));
  const wires = d.wires
    .filter((w) => w && Array.isArray(w.points) && w.points.length >= 4)
    .map((w) => ({
      ...w,
      from: w.from && ids.has(w.from.componentId) ? w.from : null,
      to: w.to && ids.has(w.to.componentId) ? w.to : null,
      label: w.label ?? '',
      cable: w.cable ?? '',
    }));
  return {
    ...base,
    gridSize: d.gridSize ?? base.gridSize,
    layers,
    components,
    wires,
    background: d.background ?? null,
  };
}
