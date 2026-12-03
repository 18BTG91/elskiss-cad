import type Konva from 'konva';
import { useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { MAX_SCALE, MIN_SCALE, useEditor } from '../store/editor';

/**
 * Fingergester på ritytan (körs före pennan och Konva):
 *  - två fingrar: nypzoom + panorering (avbryter ett påbörjat bläckdrag)
 *  - ett finger på tom yta med Välj/Panorera: panorering
 * Funktionerna returnerar true när händelsen hanterades och inte ska gå vidare.
 */
interface Pen {
  cancelStroke(): void;
  penActive(): boolean;
}

type Pt = { x: number; y: number };
type View = { x: number; y: number; scale: number };

export function useTouchNav(stageRef: RefObject<Konva.Stage | null>, pen: Pen) {
  const touches = useRef(new Map<number, Pt>());
  const mode = useRef<'none' | 'pan' | 'pinch'>('none');
  const start = useRef<{ vp: View; mid: Pt; dist: number }>({ vp: { x: 0, y: 0, scale: 1 }, mid: { x: 0, y: 0 }, dist: 1 });

  const local = (e: ReactPointerEvent): Pt => {
    const r = stageRef.current?.container().getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  };

  const geometry = () => {
    const [a, b] = [...touches.current.values()];
    if (!b) return { mid: a, dist: 1 };
    return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };

  const begin = (m: 'pan' | 'pinch') => {
    mode.current = m;
    const g = geometry();
    start.current = { vp: { ...useEditor.getState().viewport }, mid: g.mid, dist: g.dist };
  };

  const swallow = (e: ReactPointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>): boolean => {
    if (e.pointerType !== 'touch' || pen.penActive()) return false;
    touches.current.set(e.pointerId, local(e));
    if (touches.current.size === 2) {
      pen.cancelStroke();
      begin('pinch');
      swallow(e);
      return true;
    }
    if (touches.current.size > 2) {
      swallow(e);
      return true;
    }
    // Ett finger: panorera om verktyget är Panorera, eller Välj på tom yta.
    const tool = useEditor.getState().tool;
    const stage = stageRef.current;
    const onEmpty = !!stage && !stage.getIntersection(local(e));
    if (tool === 'pan' || (tool === 'select' && onEmpty)) {
      begin('pan');
      swallow(e);
      return true;
    }
    return false;
  };

  const move = (e: ReactPointerEvent<HTMLDivElement>): boolean => {
    if (e.pointerType !== 'touch' || !touches.current.has(e.pointerId)) return false;
    touches.current.set(e.pointerId, local(e));
    if (mode.current === 'none') return false;
    swallow(e);
    const { vp, mid, dist } = start.current;
    const g = geometry();
    const scale = mode.current === 'pinch' ? Math.min(MAX_SCALE, Math.max(MIN_SCALE, (vp.scale * g.dist) / dist)) : vp.scale;
    // Håll världspunkten under startmitten kvar under fingrarnas nuvarande mitt.
    const wx = (mid.x - vp.x) / vp.scale;
    const wy = (mid.y - vp.y) / vp.scale;
    useEditor.getState().setViewport({ scale, x: g.mid.x - wx * scale, y: g.mid.y - wy * scale });
    return true;
  };

  const up = (e: ReactPointerEvent<HTMLDivElement>): boolean => {
    if (e.pointerType !== 'touch' || !touches.current.has(e.pointerId)) return false;
    touches.current.delete(e.pointerId);
    if (mode.current === 'none') return false;
    swallow(e);
    if (touches.current.size === 0) mode.current = 'none';
    else if (touches.current.size === 1) begin('pan'); // ett finger kvar: fortsätt panorera
    return true;
  };

  return { down, move, up };
}
