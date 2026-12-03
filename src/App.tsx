import type Konva from 'konva';
import { useEffect, useRef } from 'react';
import { CadCanvas } from './canvas/CadCanvas';
import { saveProjectFile } from './io/fileIO';
import { useEditor } from './store/editor';
import { LayersPanel } from './ui/LayersPanel';
import { Palette } from './ui/Palette';
import { PenPanel } from './ui/PenPanel';
import { PropertiesPanel } from './ui/PropertiesPanel';
import { SimPanel } from './ui/SimPanel';
import { useSim } from './store/sim';
import { useUi } from './store/ui';
import { MobileNav } from './ui/MobileNav';
import { StatusBar } from './ui/StatusBar';
import { Toasts } from './ui/Toasts';
import { OptionsBar, Toolbar } from './ui/Toolbar';

export default function App() {
  const stageRef = useRef<Konva.Stage | null>(null);
  const drawer = useUi((s) => s.drawer);

  // Globala kortkommandon (Esc, Enter och mellanslag hanteras i ritytan).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')) return;
      const s = useEditor.getState();
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (mod) {
        if (key === 'z') {
          e.preventDefault();
          if (e.shiftKey) s.redo();
          else s.undo();
        } else if (key === 'y') {
          e.preventDefault();
          s.redo();
        } else if (key === 's') {
          e.preventDefault();
          saveProjectFile(s.project);
        }
        return;
      }
      switch (key) {
        case 'v': s.setTool('select'); break;
        case 'w': s.setTool('wire'); break;
        case 'h': s.setTool('pan'); break;
        case 'p':
        case 'd': s.setTool('pen'); break;
        case 'e': s.setTool('erase'); break;
        case 's': useSim.getState().toggle(); break;
        case 'r': s.rotateSelected(); break;
        case 'm': s.mirrorSelected(); break;
        case 'f': s.zoomToFit(); break;
        case 'delete':
        case 'backspace':
          e.preventDefault();
          s.deleteSelected();
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="app" data-drawer={drawer ?? undefined}>
      <Toolbar stageRef={stageRef} />
      <OptionsBar />
      <Palette />
      <main className="workspace">
        <CadCanvas stageRef={stageRef} />
        <Toasts />
      </main>
      <aside className="panel inspector">
        <SimPanel />
        <PenPanel />
        <PropertiesPanel />
        <LayersPanel />
      </aside>
      <StatusBar />
      {drawer && <div className="drawer-backdrop" onClick={() => useUi.getState().setDrawer(null)} />}
      <MobileNav />
    </div>
  );
}
