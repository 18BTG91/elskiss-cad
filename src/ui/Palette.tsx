import { useEffect, useRef, useState, type DragEvent } from 'react';
import { SYMBOL_DND_MIME } from '../canvas/CadCanvas';
import { SKETCHES } from '../ink/sketches';
import type { Primitive, Rect, SymbolCategory, SymbolDef } from '../model/types';
import { useEditor, type Tool } from '../store/editor';
import { useUi } from '../store/ui';
import { drawPrimitives } from '../symbols/draw';
import { computeBounds } from '../symbols/helpers';
import { CATEGORY_LABELS, SYMBOL_LIST, SYMBOLS } from '../symbols/library';

/** Färger för ikoner på mörk bakgrund. */
export const ICON_IEC = '#7dd3fc';
export const ICON_SKETCH = '#f59e0b';

/** Ritar primitiver skalade in i en kvadratisk ikon. */
export function PrimIcon({
  primitives,
  bounds,
  color = ICON_IEC,
  size = 44,
}: {
  primitives: Primitive[];
  bounds?: Rect;
  color?: string;
  size?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const b = bounds ?? computeBounds(primitives, []);
    const k = Math.min((size - 8) / b.w, (size - 8) / b.h, 1.3);
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (size / 2 - (b.x + b.w / 2) * k), dpr * (size / 2 - (b.y + b.h / 2) * k));
    // Fyllningar ("white") ska inte lysa vita på mörk botten.
    drawPrimitives(
      ctx,
      primitives.map((p) => ('fill' in p && p.fill === 'white' ? { ...p, fill: undefined } : p)),
      color,
      2 / Math.max(k, 0.8),
    );
  }, [primitives, bounds, color, size]);
  return <canvas ref={ref} style={{ width: size, height: size }} />;
}

export function SymbolIcon({ def, color }: { def: SymbolDef; color?: string }) {
  return <PrimIcon primitives={def.primitives} bounds={def.bounds} color={color} />;
}

const TOOLS: { id: Tool; label: string; key: string; icon: string }[] = [
  { id: 'pen', label: 'Rita skiss', key: 'D', icon: '✎' },
  { id: 'select', label: 'Välj / Flytta', key: 'V', icon: '↖' },
  { id: 'wire', label: 'Ledning', key: 'W', icon: '⌐' },
  { id: 'erase', label: 'Ta bort', key: 'E', icon: '⌫' },
];

/** Klick = placera i mitten av vyn (alternativ till dra-och-släpp). */
function placeAtCenter(type: string) {
  const { viewport: vp, canvasSize, project, addComponent } = useEditor.getState();
  const g = project.gridSize;
  const x = Math.round((canvasSize.width / 2 - vp.x) / vp.scale / g) * g;
  const y = Math.round((canvasSize.height / 2 - vp.y) / vp.scale / g) * g;
  addComponent(type, { x, y });
  useUi.getState().setDrawer(null);
}

const dragSymbol = (type: string) => (e: DragEvent) => {
  e.dataTransfer.setData(SYMBOL_DND_MIME, type);
  e.dataTransfer.effectAllowed = 'copy';
};

const WIRE_SKETCH: Primitive[] = [{ kind: 'line', points: [-30, 4, -10, -3, 10, 3, 30, -4] }];
const WIRE_IEC: Primitive[] = [{ kind: 'line', points: [-30, 0, 30, 0] }];

function SketchGuide() {
  return (
    <div className="guide">
      {SKETCHES.map((s, i) => {
        const def = SYMBOLS[s.type];
        if (!def) return null;
        return (
          <article
            key={s.type}
            className="guide-card"
            draggable
            onDragStart={dragSymbol(s.type)}
            title="Rita skissen på ritytan, dra ut kortet eller klicka på + Infoga"
          >
            <header>
              <b>
                {i + 1}. {def.name} <span className="pfx">({def.prefix}1)</span>
              </b>
              <button onClick={() => placeAtCenter(s.type)}>+ Infoga</button>
            </header>
            <div className="pair">
              <figure>
                <PrimIcon primitives={s.variants[0]} color={ICON_SKETCH} />
                <figcaption className="sk">SKISS</figcaption>
              </figure>
              <span className="arrow">→</span>
              <figure>
                <SymbolIcon def={def} />
                <figcaption>IEC</figcaption>
              </figure>
            </div>
            <p>{s.hint}</p>
          </article>
        );
      })}
      <article className="guide-card">
        <header>
          <b>{SKETCHES.length + 1}. Ledning / förbindelse</b>
        </header>
        <div className="pair">
          <figure>
            <PrimIcon primitives={WIRE_SKETCH} color={ICON_SKETCH} />
            <figcaption className="sk">SKISS</figcaption>
          </figure>
          <span className="arrow">→</span>
          <figure>
            <PrimIcon primitives={WIRE_IEC} />
            <figcaption>IEC</figcaption>
          </figure>
        </div>
        <p>Rakt eller vinklat streck – rätas ut till 0°/90° och fäster i anslutningar. Klotter raderar.</p>
      </article>
    </div>
  );
}

function Library() {
  const categories = Object.keys(CATEGORY_LABELS) as SymbolCategory[];
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Set<SymbolCategory>>(() => new Set());
  const toggle = (cat: SymbolCategory) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });

  const q = query.trim().toLowerCase();
  const matches = (def: SymbolDef) =>
    !q ||
    def.name.toLowerCase().includes(q) ||
    def.type.toLowerCase().includes(q) ||
    CATEGORY_LABELS[def.category].toLowerCase().includes(q);
  const total = SYMBOL_LIST.filter(matches).length;

  return (
    <>
      <input
        className="palette-search"
        type="search"
        placeholder={`Sök bland ${SYMBOL_LIST.length} symboler…`}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
      />
      {q && total === 0 && <p className="muted">Inga träffar på "{query}".</p>}
      {categories.map((cat) => {
        const defs = SYMBOL_LIST.filter((s) => s.category === cat && matches(s));
        if (defs.length === 0) return null;
        const open = !!q || !collapsed.has(cat);
        return (
          <section key={cat} className="palette-cat">
            <h3>
              <button className="cat-toggle" onClick={() => toggle(cat)} aria-expanded={open}>
                <span className="chev">{open ? '▾' : '▸'}</span>
                {CATEGORY_LABELS[cat]}
                <span className="count">{defs.length}</span>
              </button>
            </h3>
            {open && (
              <div className="palette-grid">
                {defs.map((def) => (
                  <button
                    key={def.type}
                    className="palette-item"
                    draggable
                    title={`${def.name} – dra ut på ritytan eller klicka`}
                    onDragStart={dragSymbol(def.type)}
                    onClick={() => placeAtCenter(def.type)}
                  >
                    <SymbolIcon def={def} />
                    <span>{def.name}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

export function Palette() {
  const tool = useEditor((s) => s.tool);
  const setTool = useEditor((s) => s.setTool);
  const [tab, setTab] = useState<'guide' | 'library'>('guide');

  return (
    <aside className="panel palette">
      <h2>Ritverktyg</h2>
      <div className="tools">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            className={tool === t.id ? 'active' : ''}
            onClick={() => {
              setTool(t.id);
              useUi.getState().setDrawer(null);
            }}
            title={`${t.label} (${t.key})`}
          >
            <span className="ico">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'guide'} className={tab === 'guide' ? 'active' : ''} onClick={() => setTab('guide')}>
          Skissguide ({SKETCHES.length + 1})
        </button>
        <button
          role="tab"
          aria-selected={tab === 'library'}
          className={tab === 'library' ? 'active' : ''}
          onClick={() => setTab('library')}
        >
          Bibliotek ({SYMBOL_LIST.length})
        </button>
      </div>
      {tab === 'guide' ? (
        <>
          <p className="muted guide-intro">Rita skissen på ritytan eller klicka "+ Infoga". Alla bibliotekets symboler känns igen – guiden visar de vanligaste.</p>
          <SketchGuide />
        </>
      ) : (
        <Library />
      )}
    </aside>
  );
}
