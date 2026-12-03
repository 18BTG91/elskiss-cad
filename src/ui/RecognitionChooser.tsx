import type { Candidate } from '../ink/recognizer';
import type { ChooserState } from '../canvas/usePen';
import type { Viewport } from '../store/editor';
import { SYMBOLS } from '../symbols/library';
import { SymbolIcon } from './Palette';

interface Props {
  state: ChooserState;
  viewport: Viewport;
  onChoose(c: Candidate): void;
  onClose(): void;
}

const pct = (c: Candidate) => `${Math.round(c.confidence * 100)} %`;

/**
 * Visas intill en tolkad skiss: bästa gissningen och alternativ.
 * Ett val av ett annat alternativ byter symbol och sparas som inlärd mall.
 */
export function RecognitionChooser({ state, viewport, onChoose, onClose }: Props) {
  const placed = state.componentId !== null;
  const [best, ...rest] = state.candidates;
  const alternatives = placed ? rest : state.candidates;
  const left = viewport.x + state.anchor.x * viewport.scale + 14;
  const top = viewport.y + state.anchor.y * viewport.scale;

  return (
    <div className="ink-chooser" style={{ left, top }} onPointerDown={(e) => e.stopPropagation()}>
      <header>
        {placed ? (
          <>
            <span className="ok">✓</span> {SYMBOLS[best.type]?.name} <em>{pct(best)}</em>
          </>
        ) : (
          <>Osäker tolkning – välj symbol</>
        )}
        <button className="close" onClick={onClose} title="Stäng (Esc)">
          ×
        </button>
      </header>
      {placed && <div className="sub">Fel symbol? Välj rätt – ditt val lärs in.</div>}
      <div className="alts">
        {alternatives.map((c) => {
          const def = SYMBOLS[c.type];
          if (!def) return null;
          return (
            <button key={c.type} onClick={() => onChoose(c)} title={`${def.name} (${pct(c)})${c.learned ? ' – inlärd' : ''}`}>
              <SymbolIcon def={def} />
              <span>{def.name}</span>
              <em>
                {pct(c)}
                {c.learned ? ' ★' : ''}
              </em>
            </button>
          );
        })}
      </div>
    </div>
  );
}
