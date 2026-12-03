import { useRef } from 'react';
import { readImageFile } from '../io/fileIO';
import { useEditor } from '../store/editor';

export function LayersPanel() {
  const project = useEditor((s) => s.project);
  const { setLayer, setBackground, commit } = useEditor.getState();
  const fileRef = useRef<HTMLInputElement>(null);
  const bg = project.background;

  const importImage = async (file: File) => {
    try {
      const img = await readImageFile(file);
      setBackground({ ...img, x: 0, y: 0, scale: 1, opacity: 0.5 });
      setLayer('background', { visible: true });
    } catch (err) {
      alert((err as Error).message);
    }
  };

  return (
    <section className="layers">
      <h2>Lager</h2>
      <ul>
        {[...project.layers].reverse().map((l) => (
          <li key={l.id}>
            <button
              className={`icon ${l.visible ? 'on' : ''}`}
              title={l.visible ? 'Dölj' : 'Visa'}
              onClick={() => setLayer(l.id, { visible: !l.visible })}
            >
              {l.visible ? '👁' : '–'}
            </button>
            <button
              className={`icon ${l.locked ? 'on' : ''}`}
              title={l.locked ? 'Lås upp' : 'Lås'}
              onClick={() => setLayer(l.id, { locked: !l.locked })}
            >
              {l.locked ? '🔒' : '🔓'}
            </button>
            <span>{l.name}</span>
          </li>
        ))}
      </ul>

      <h3>Planritning</h3>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importImage(f);
          e.target.value = '';
        }}
      />
      <div className="row">
        <button onClick={() => fileRef.current?.click()}>{bg ? 'Byt bild…' : 'Importera bild…'}</button>
        {bg && (
          <button className="danger" onClick={() => setBackground(null)}>
            Ta bort
          </button>
        )}
      </div>
      {bg && (
        <>
          <label className="field">
            <span>Opacitet {Math.round(bg.opacity * 100)} %</span>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={bg.opacity}
              onPointerDown={commit}
              onChange={(e) => setBackground({ ...bg, opacity: Number(e.target.value) }, false)}
            />
          </label>
          <label className="field">
            <span>Skala</span>
            <input
              type="number"
              min={0.05}
              step={0.05}
              value={bg.scale}
              onFocus={commit}
              onChange={(e) => {
                const scale = Number(e.target.value);
                if (scale > 0) setBackground({ ...bg, scale }, false);
              }}
            />
          </label>
        </>
      )}
    </section>
  );
}
