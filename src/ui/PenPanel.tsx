import { useState } from 'react';
import { forgetLearned, learnedCount } from '../ink/recognizer';
import { useEditor } from '../store/editor';

/** Pennans gester och inlärning – visas när "Rita skiss" är valt. */
export function PenPanel() {
  const tool = useEditor((s) => s.tool);
  const [count, setCount] = useState(learnedCount);
  if (tool !== 'pen') return null;

  return (
    <section className="pen-panel" onMouseEnter={() => setCount(learnedCount())}>
      <h2>Skissläge</h2>
      <ul className="gestures">
        <li><b>Symbol</b> – rita, den omvandlas när du slutar (<kbd>Enter</kbd> direkt)</li>
        <li><b>Streck</b> – blir en ledning som fäster i anslutningar</li>
        <li><b>Klotter</b> över något – raderar</li>
        <li><b>Fel tolkning?</b> Välj rätt i rutan – ditt val lärs in</li>
      </ul>
      <div className="row">
        <span className="muted">Inlärda skisser: {count}</span>
        {count > 0 && (
          <button
            onClick={() => {
              if (confirm('Glöm alla inlärda skisser?')) {
                forgetLearned();
                setCount(0);
              }
            }}
          >
            Glöm
          </button>
        )}
      </div>
    </section>
  );
}
