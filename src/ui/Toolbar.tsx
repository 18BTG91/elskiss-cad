import type Konva from 'konva';
import { useRef, type RefObject } from 'react';
import { EXAMPLES } from '../ink/examples';
import { exportPNG, exportSVG, openProjectFile, saveProjectFile } from '../io/fileIO';
import { CONDUCTOR_ORDER, CONDUCTORS } from '../model/conductors';
import { useEditor } from '../store/editor';
import { useSim } from '../store/sim';
import { useUi } from '../store/ui';

const EXAMPLE_STYLE: Record<string, string> = { 'astro-plejd': 'ex-blue', contactor: 'ex-violet', basic: 'ex-green' };

/** Sidhuvud: namn, exempel och fil-/exportåtgärder. */
export function Toolbar({ stageRef }: { stageRef: RefObject<Konva.Stage | null> }) {
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const { undo, redo, newProject, loadProject } = useEditor.getState();
  const simRunning = useSim((s) => s.running);
  const openRef = useRef<HTMLInputElement>(null);

  const run = (fn: () => unknown) => async () => {
    try {
      await fn();
    } catch (err) {
      useUi.getState().toast('Något gick fel', (err as Error).message);
    }
  };

  return (
    <header className="toolbar">
      <div className="brand">
        <span className="logo">⚡</span>
        <div>
          <div className="title">
            ElSkiss CAD <span className="badge">IEC 60617</span>
          </div>
          <div className="subtitle">Skissa frihand eller infoga · symboler, ledningar och scheman</div>
        </div>
      </div>

      <div className="examples">
        {EXAMPLES.map((ex) => (
          <button
            key={ex.id}
            className={`ex ${EXAMPLE_STYLE[ex.id] ?? ''}`}
            onClick={() => useUi.getState().playExample(ex.id)}
            title={`${ex.detail} (ersätter ritningen – kan ångras)`}
          >
            ▶ <span className="ex-pre">Exempel: </span>{ex.label}
          </button>
        ))}
      </div>

      <div className="actions">
        <button
          className={`sim ${simRunning ? 'on' : ''}`}
          onClick={() => useSim.getState().toggle()}
          title="Simulera kretsen – se var det är spänning och vad som går (S)"
        >
          {simRunning ? '■ Stoppa' : '⚡ Simulera'}
        </button>
        <span className="sep" />
        <button disabled={!canUndo} onClick={undo} title="Ångra (Ctrl+Z)">
          ↶ Ångra
        </button>
        <button disabled={!canRedo} onClick={redo} title="Gör om (Ctrl+Y)">
          ↷
        </button>
        <span className="sep" />
        <button onClick={() => confirm('Rensa ritytan? Det kan ångras med Ctrl+Z.') && newProject()} title="Nytt projekt">
          ✕ Rensa
        </button>
        <button onClick={() => openRef.current?.click()}>Öppna</button>
        <button onClick={() => saveProjectFile(useEditor.getState().project)} title="Spara som JSON (Ctrl+S)">
          Spara
        </button>
        <input
          ref={openRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f)
              void run(async () => {
                loadProject(await openProjectFile(f));
                requestAnimationFrame(() => useEditor.getState().zoomToFit());
              })();
          }}
        />
        <button className="primary" onClick={run(() => exportSVG(useEditor.getState().project))} title="Ladda ner vektorgrafik">
          ⤓ SVG
        </button>
        <button
          className="outline"
          onClick={run(() => {
            const stage = stageRef.current;
            if (stage) return exportPNG(stage, useEditor.getState().project);
          })}
          title="Ladda ner högupplöst bild"
        >
          ⤓ PNG
        </button>
      </div>
    </header>
  );
}

/** Alternativrad: omvandling, rutnät, ledartyp och vy. */
export function OptionsBar() {
  const autoConvert = useUi((s) => s.autoConvert);
  const convertDelay = useUi((s) => s.convertDelay);
  const showGrid = useUi((s) => s.showGrid);
  const showTerminalLabels = useUi((s) => s.showTerminalLabels);
  const conductor = useEditor((s) => s.conductor);
  const grid = useEditor((s) => s.project.gridSize);
  const set = useUi((s) => s.set);
  const { setConductor, zoomToFit } = useEditor.getState();

  return (
    <div className="optionsbar">
      <label className="switch" title="Omvandla skissen automatiskt när du slutat rita">
        <input type="checkbox" checked={autoConvert} onChange={(e) => set({ autoConvert: e.target.checked })} />
        <i />
        Auto-omvandla skiss
      </label>
      <select
        value={convertDelay}
        disabled={!autoConvert}
        onChange={(e) => set({ convertDelay: Number(e.target.value) })}
        title="Väntetid efter sista draget"
      >
        {[400, 650, 900, 1200, 1800].map((ms) => (
          <option key={ms} value={ms}>
            {ms} ms
          </option>
        ))}
      </select>
      <label className="check">
        <input type="checkbox" checked={showGrid} onChange={(e) => set({ showGrid: e.target.checked })} />
        CAD-rutnät ({grid})
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={showTerminalLabels}
          onChange={(e) => set({ showTerminalLabels: e.target.checked })}
        />
        Anslutningsnamn
      </label>

      <div className="conductors" title="Ledartyp för nya ledningar (ritade eller skissade)">
        <span className="lbl">Ledare</span>
        {CONDUCTOR_ORDER.map((k) => {
          const c = CONDUCTORS[k];
          return (
            <button key={k} className={conductor === k ? 'active' : ''} onClick={() => setConductor(k)} title={c.name}>
              <i
                className="swatch"
                style={{
                  background: c.stripe ? `repeating-linear-gradient(45deg, ${c.color} 0 4px, ${c.stripe} 4px 8px)` : c.color,
                }}
              />
              {c.short}
            </button>
          );
        })}
      </div>

      <button className="fit" onClick={zoomToFit} title="Anpassa vy (F)">
        ⤢ Anpassa vy
      </button>
    </div>
  );
}
