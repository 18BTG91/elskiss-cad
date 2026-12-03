import { useEditor } from '../store/editor';

const HINTS = {
  select: 'Klicka för att markera, dra för att flytta. R roterar, Del tar bort.',
  wire: 'Klicka för att starta/lägga brytpunkt. Klick på anslutningspunkt eller Enter avslutar. Shift byter vinkel.',
  pan: 'Dra för att panorera. Mushjul zoomar.',
  pen: 'Rita en symbol – den omvandlas när du slutar rita. Linje = ledning, klotter = radera. Enter omvandlar direkt, Esc slänger.',
  erase: 'Klicka eller dra över symboler och ledningar för att ta bort dem.',
} as const;

export function StatusBar() {
  const cursor = useEditor((s) => s.cursor);
  const scale = useEditor((s) => s.viewport.scale);
  const tool = useEditor((s) => s.tool);
  const grid = useEditor((s) => s.project.gridSize);
  const comps = useEditor((s) => s.project.components.length);
  const wires = useEditor((s) => s.project.wires.length);
  return (
    <footer className="statusbar">
      <span>Komponenter: {comps}</span>
      <span>Ledningar: {wires}</span>
      <span>
        X {Math.round(cursor.x)} · Y {Math.round(cursor.y)}
      </span>
      <span>Zoom {Math.round(scale * 100)} %</span>
      <span>Rutnät {grid}</span>
      <span className="hint">{HINTS[tool]}</span>
    </footer>
  );
}
