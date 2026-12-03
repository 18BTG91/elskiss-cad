import { CONDUCTOR_ORDER, CONDUCTORS } from '../model/conductors';
import type { ComponentProps, ConductorKind } from '../model/types';
import { useEditor } from '../store/editor';
import { SYMBOLS } from '../symbols/library';

function Field({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange(v: string): void;
}) {
  const commit = useEditor((s) => s.commit);
  return (
    <label className="field">
      <span>{label}</span>
      {/* commit vid fokus ⇒ hela redigeringen blir ett ångra-steg */}
      <input value={value} placeholder={placeholder} onFocus={commit} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function PropertiesPanel() {
  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const { setComponentProps, setWire, rotateSelected, mirrorSelected, deleteSelected, renameProject, commit } =
    useEditor.getState();

  if (selection?.kind === 'component') {
    const c = project.components.find((x) => x.id === selection.id);
    const def = c && SYMBOLS[c.type];
    if (c && def) {
      const set = (k: keyof ComponentProps) => (v: string) => setComponentProps(c.id, { [k]: v });
      return (
        <section className="props">
          <h2>{def.name}</h2>
          <Field label="Beteckning" value={c.props.designation} onChange={set('designation')} />
          <Field label="Beskrivning" value={c.props.description} placeholder="t.ex. C10, 30 mA" onChange={set('description')} />
          <Field label="Grupp" value={c.props.group} placeholder="t.ex. 3" onChange={set('group')} />
          <Field label="Kabeltyp" value={c.props.cable} placeholder="t.ex. EKK 3G1,5" onChange={set('cable')} />
          <div className="row">
            <button onClick={rotateSelected} title="Rotera 90° (R)">⟳ Rotera</button>
            <button onClick={mirrorSelected} title="Spegla (M)">⇋ Spegla</button>
            <button className="danger" onClick={deleteSelected} title="Ta bort (Del)">Ta bort</button>
          </div>
          <p className="muted">
            Läge ({c.x}, {c.y}) · {c.rotation}°{c.mirrored ? ' · speglad' : ''}
          </p>
        </section>
      );
    }
  }

  if (selection?.kind === 'wire') {
    const w = project.wires.find((x) => x.id === selection.id);
    if (w) {
      return (
        <section className="props">
          <h2>Ledare</h2>
          <label className="field">
            <span>Ledartyp</span>
            <select
              value={w.conductor}
              onChange={(e) => {
                commit();
                setWire(w.id, { conductor: e.target.value as ConductorKind });
              }}
            >
              {CONDUCTOR_ORDER.map((k) => (
                <option key={k} value={k}>
                  {CONDUCTORS[k].name}
                </option>
              ))}
            </select>
          </label>
          <Field label="Märkning" value={w.label} placeholder="t.ex. L1, N, PE" onChange={(v) => setWire(w.id, { label: v })} />
          <Field label="Kabeltyp" value={w.cable} placeholder="t.ex. EKK 3G1,5" onChange={(v) => setWire(w.id, { cable: v })} />
          <p className="muted">
            {w.points.length / 2} punkter · {w.from ? 'ansluten' : 'fri'} → {w.to ? 'ansluten' : 'fri'}
          </p>
          <div className="row">
            <button className="danger" onClick={deleteSelected}>Ta bort</button>
          </div>
        </section>
      );
    }
  }

  return (
    <section className="props">
      <h2>Projekt</h2>
      <Field label="Namn" value={project.name} onChange={renameProject} />
      <p className="muted">
        {project.components.length} symboler · {project.wires.length} ledare
      </p>
      <h3>Kortkommandon</h3>
      <ul className="shortcuts">
        <li><kbd>D</kbd> Rita skiss · <kbd>V</kbd> Välj/Flytta · <kbd>W</kbd> Ledning · <kbd>E</kbd> Ta bort · <kbd>H</kbd> Panorera</li>
        <li><kbd>R</kbd> Rotera · <kbd>M</kbd> Spegla · <kbd>Del</kbd> Ta bort</li>
        <li><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Y</kbd> Ångra / Gör om</li>
        <li><kbd>Mellanslag</kbd>/mitthjul + dra: panorera · hjul: zoom</li>
        <li>Ledning: klick = brytpunkt, <kbd>Shift</kbd> = byt vinkel, klick på anslutning/dubbelklick/<kbd>Enter</kbd> = klar</li>
        <li><kbd>F</kbd> Anpassa vy · <kbd>Esc</kbd> Avbryt</li>
      </ul>
    </section>
  );
}
