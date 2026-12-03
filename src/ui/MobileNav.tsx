import { useEditor, type Tool } from '../store/editor';
import { useUi } from '../store/ui';

const TOOLS: { id: Tool; label: string; icon: string }[] = [
  { id: 'pen', label: 'Rita', icon: '✎' },
  { id: 'select', label: 'Välj', icon: '↖' },
  { id: 'wire', label: 'Ledning', icon: '⌐' },
  { id: 'erase', label: 'Ta bort', icon: '⌫' },
];

/** Bottenrad på mobil: symbolpalett, verktyg och egenskapspanel (dold på stora skärmar). */
export function MobileNav() {
  const tool = useEditor((s) => s.tool);
  const drawer = useUi((s) => s.drawer);
  const setDrawer = useUi((s) => s.setDrawer);
  const toggle = (d: 'palette' | 'inspector') => setDrawer(drawer === d ? null : d);

  return (
    <nav className="mobile-nav">
      <button className={drawer === 'palette' ? 'active' : ''} onClick={() => toggle('palette')}>
        <span>☰</span>Symboler
      </button>
      {TOOLS.map((t) => (
        <button
          key={t.id}
          className={tool === t.id && !drawer ? 'active' : ''}
          onClick={() => {
            useEditor.getState().setTool(t.id);
            setDrawer(null);
          }}
        >
          <span>{t.icon}</span>
          {t.label}
        </button>
      ))}
      <button className={drawer === 'inspector' ? 'active' : ''} onClick={() => toggle('inspector')}>
        <span>⚙</span>Panel
      </button>
    </nav>
  );
}
