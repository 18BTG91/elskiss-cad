import { TONE_COLOR } from '../canvas/SimOverlay';
import { clockOf, fmtClock } from '../sim/engine';
import { useEditor } from '../store/editor';
import { useSim } from '../store/sim';
import { SYMBOLS } from '../symbols/library';

const SPEEDS = [
  { v: 1, label: '1× realtid' },
  { v: 60, label: '1 min/s' },
  { v: 600, label: '10 min/s' },
  { v: 3600, label: '1 h/s' },
];

/** Simuleringspanel: klocka, legend och läge för varje apparat. */
export function SimPanel() {
  const running = useSim((s) => s.running);
  const result = useSim((s) => s.result);
  const time = useSim((s) => s.time);
  const paused = useSim((s) => s.paused);
  const speed = useSim((s) => s.speed);
  const components = useEditor((s) => s.project.components);
  if (!running || !result) return null;
  const { setPaused, setSpeed, setClock, press, release, reset, stop } = useSim.getState();

  const pct = (s: number) => `${((Math.min(86400, Math.max(0, s)) / 86400) * 100).toFixed(2)}%`;
  const { rise, set } = result.sun;
  const sky = `linear-gradient(90deg, #1e293b 0 ${pct(rise - 1800)}, #f59e0b ${pct(rise)}, #7dd3fc ${pct(rise + 3600)} ${pct(set - 3600)}, #f97316 ${pct(set)}, #1e293b ${pct(set + 1800)} 100%)`;
  const rows = components.filter((c) => result.comps[c.id]);

  return (
    <section className="panel-section sim-panel">
      <h2>
        <span className="live-dot" /> Simulering
        <button className="link" onClick={stop}>
          Stoppa
        </button>
      </h2>

      <div className="sim-clock">
        <b>{fmtClock(time)}</b>
        <button onClick={() => setPaused(!paused)} title={paused ? 'Fortsätt' : 'Pausa tiden'}>
          {paused ? '▶' : '❚❚'}
        </button>
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} title="Tidens hastighet">
          {SPEEDS.map((s) => (
            <option key={s.v} value={s.v}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <input
        className="sim-time"
        type="range"
        min={0}
        max={86340}
        step={60}
        value={Math.floor(clockOf(time) / 60) * 60}
        style={{ background: sky }}
        onChange={(e) => setClock(Number(e.target.value))}
        title="Dra för att ändra klockslag (tidur och astrour)"
      />
      <p className="muted sim-sun">
        ☀ upp {fmtClock(rise)} · ned {fmtClock(set)} <span>(Stockholm, i dag)</span>
      </p>

      {!result.hasSource && (
        <p className="sim-warn">
          Ingen matning: lägg till batteri/generator, eller en fri ledningsände märkt <b>L1</b> (fas) och <b>N</b>.
        </p>
      )}
      {result.short && <p className="sim-warn fault">Kortslutning – fas och nolla möts utan last.</p>}

      <ul className="sim-list">
        {rows.map((c) => {
          const cs = result.comps[c.id];
          return (
            <li
              key={c.id}
              className={cs.interactive ? 'clickable' : ''}
              onPointerDown={cs.interactive ? () => press(c.id) : undefined}
              onPointerUp={cs.interactive ? () => release(c.id) : undefined}
              onPointerLeave={cs.interactive ? () => release(c.id) : undefined}
              title={cs.interactive ? (cs.interactive === 'momentary' ? 'Håll nere för att trycka' : 'Klicka för att manövrera') : undefined}
            >
              <span className="des">{c.props.designation || '–'}</span>
              <span className="nm">{c.props.description || SYMBOLS[c.type]?.name}</span>
              <span className="pill" style={{ background: cs.tone === 'off' ? undefined : TONE_COLOR[cs.tone] }}>
                {cs.status}
              </span>
            </li>
          );
        })}
      </ul>

      <div className="sim-legend">
        <span><i style={{ background: '#ef4444' }} /> fas</span>
        <span><i style={{ background: '#3b82f6' }} /> nolla/−</span>
        <span><i className="flow" /> ström</span>
        <span><i style={{ background: '#16a34a' }} /> påverkad</span>
      </div>
      <p className="muted sim-help">
        Klicka på brytare, säkringar och moduler på ritytan (☝) – tryckknappar hålls nere. Du kan rita och koppla om medan
        simuleringen går. Kontakter med samma beteckning som en spole (t.ex. K1) följer spolen.
      </p>
      <button className="sim-reset" onClick={reset}>
        ↺ Återställ lägen
      </button>
    </section>
  );
}
