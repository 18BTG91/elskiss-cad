import Konva from 'konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Circle, Group, Image as KImage, Layer, Line, Stage, Text } from 'react-konva';
import { CONDUCTORS } from '../model/conductors';
import {
  componentLabel,
  componentLabelPos,
  orthoRoute,
  preferHorizontal,
  simplify,
  snap,
  toFlat,
  transformPoint,
  wireLabel,
  wireLabelPos,
} from '../model/geometry';
import type { BackgroundImage, TerminalRef, Vec2 } from '../model/types';
import { getLayer, MAX_SCALE, MIN_SCALE, useEditor } from '../store/editor';
import { SYMBOLS } from '../symbols/library';
import { Grid } from './Grid';
import { SymbolNode } from './SymbolNode';
import { WIRE_WIDTH, WireShape } from './WireShape';
import { usePen } from './usePen';
import { useTouchNav } from './useTouchNav';
import { RecognitionChooser } from '../ui/RecognitionChooser';
import { useUi } from '../store/ui';
import type { FadingInk } from './usePen';
import { SimBadges, SimComps, SimWires } from './SimOverlay';
import { useSim } from '../store/sim';

export const SYMBOL_DND_MIME = 'application/x-elskiss-symbol';
/** Färg på skissbläck (som i skissguiden). */
export const INK = '#f59e0b';
const MONO = 'JetBrains Mono, Cascadia Mono, Consolas, monospace';

interface SnapResult {
  pos: Vec2;
  ref: TerminalRef | null;
}

interface Draft {
  points: Vec2[];
  from: TerminalRef | null;
}

const sameRef = (a: TerminalRef | null, b: TerminalRef | null) =>
  !!a && !!b && a.componentId === b.componentId && a.terminalId === b.terminalId;

const isTyping = (e: KeyboardEvent) =>
  e.target instanceof HTMLElement && !!e.target.closest('input, textarea, select, [contenteditable]');

export function CadCanvas({ stageRef }: { stageRef: RefObject<Konva.Stage | null> }) {
  const containerRef = useRef<HTMLDivElement>(null);

  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const tool = useEditor((s) => s.tool);
  const conductor = useEditor((s) => s.conductor);
  const viewport = useEditor((s) => s.viewport);
  const size = useEditor((s) => s.canvasSize);
  const showGrid = useUi((s) => s.showGrid);
  const showTerminalLabels = useUi((s) => s.showTerminalLabels);
  const autoConvert = useUi((s) => s.autoConvert);
  const simRunning = useSim((s) => s.running);
  const { setCanvasSize, setViewport, setCursor, select, commit, moveComponent, addComponent, addWire, setTool } =
    useEditor.getState();

  const [draft, setDraftState] = useState<Draft | null>(null);
  /** Uppdaterar ref:en synkront så att händelser i samma tick ser nytt utkast. */
  const setDraft = useCallback((d: Draft | null) => {
    draftRef.current = d;
    setDraftState(d);
  }, []);
  const [hover, setHover] = useState<SnapResult | null>(null);
  const [shift, setShift] = useState(false);
  const [spaceDown, setSpaceDown] = useState(false);
  const [panning, setPanning] = useState(false);
  const panRef = useRef<{ x: number; y: number } | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const layers = {
    background: getLayer(project, 'background'),
    wiring: getLayer(project, 'wiring'),
    symbols: getLayer(project, 'symbols'),
    text: getLayer(project, 'text'),
  };

  // ------------------------------------------------------------ Storlek
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setCanvasSize({ width: Math.floor(width), height: Math.floor(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [setCanvasSize]);

  // Avbryt pågående ledning när verktyget byts.
  useEffect(() => {
    if (tool !== 'wire') {
      setDraft(null);
      setHover(null);
    }
  }, [tool, setDraft]);

  // ------------------------------------------------------------ Ledningar
  const finishDraft = useCallback(
    (points: Vec2[], from: TerminalRef | null, to: TerminalRef | null) => {
      const pts = simplify(points);
      if (pts.length >= 2) addWire({ points: toFlat(pts), from, to, conductor: useEditor.getState().conductor });
      setDraft(null);
    },
    [addWire, setDraft],
  );

  /** Snäpper till närmaste anslutningspunkt (inom 12 px), annars till rutnätet. */
  const snapAt = useCallback(
    (world: Vec2): SnapResult => {
      const { project: p, viewport: vp } = useEditor.getState();
      let best: SnapResult | null = null;
      let bestDist = 12 / vp.scale;
      if (getLayer(p, 'symbols').visible) {
        for (const c of p.components) {
          for (const t of SYMBOLS[c.type]?.terminals ?? []) {
            const pos = transformPoint(c, t);
            const d = Math.hypot(pos.x - world.x, pos.y - world.y);
            if (d <= bestDist) {
              bestDist = d;
              best = { pos, ref: { componentId: c.id, terminalId: t.id } };
            }
          }
        }
      }
      return best ?? { pos: { x: snap(world.x, p.gridSize), y: snap(world.y, p.gridSize) }, ref: null };
    },
    [],
  );

  const pen = usePen(containerRef, snapAt);
  const touch = useTouchNav(stageRef, pen);
  /** Fingergester först; annars pennan (som i sin tur släpper fram Konva). */
  const pointerHandlers = {
    onPointerDownCapture: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!touch.down(e)) pen.handlers.onPointerDownCapture(e);
    },
    onPointerMoveCapture: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!touch.move(e)) pen.handlers.onPointerMoveCapture(e);
    },
    onPointerUpCapture: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!touch.up(e)) pen.handlers.onPointerUpCapture(e);
    },
    onPointerCancelCapture: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!touch.up(e)) pen.handlers.onPointerCancelCapture(e);
    },
  };

  const handleWireClick = (hit: SnapResult, invert: boolean) => {
    const d = draftRef.current;
    if (!d) {
      setDraft({ points: [hit.pos], from: hit.ref });
      return;
    }
    const last = d.points[d.points.length - 1];
    // Klick på samma punkt igen (t.ex. dubbelklick) avslutar som fri ände.
    if (hit.pos.x === last.x && hit.pos.y === last.y) {
      if (d.points.length >= 2) finishDraft(d.points, d.from, null);
      return;
    }
    const points = [...d.points, ...orthoRoute(last, hit.pos, preferHorizontal(last, hit.pos, invert))];
    const closesOnTerminal = hit.ref && !(sameRef(hit.ref, d.from) && simplify(points).length < 2);
    if (closesOnTerminal) finishDraft(points, d.from, hit.ref);
    else setDraft({ ...d, points });
  };

  // ------------------------------------------------------------ Tangentbord
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShift(true);
      if (isTyping(e)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setSpaceDown(true);
      } else if (e.key === 'Escape') {
        if (draftRef.current) setDraft(null);
        else select(null);
      } else if (e.key === 'Enter' && draftRef.current) {
        finishDraft(draftRef.current.points, draftRef.current.from, null);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShift(false);
      if (e.code === 'Space') setSpaceDown(false);
    };
    const stopPan = () => {
      panRef.current = null;
      setPanning(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('mouseup', stopPan);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('mouseup', stopPan);
    };
  }, [finishDraft, select, setDraft]);

  // ------------------------------------------------------------ Mus
  const onMouseDown = (e: KonvaEventObject<PointerEvent>) => {
    const stage = e.target.getStage();
    if (!stage) return;
    const evt = e.evt;
    if (evt.button === 1 || tool === 'pan' || spaceDown) {
      evt.preventDefault();
      panRef.current = { x: evt.clientX, y: evt.clientY };
      setPanning(true);
      return;
    }
    if (evt.button !== 0) return;
    const world = stage.getRelativePointerPosition();
    if (!world) return;
    if (tool === 'wire') {
      if (!layers.wiring.locked && layers.wiring.visible) handleWireClick(snapAt(world), evt.shiftKey);
      return;
    }
    if (e.target === stage) select(null);
  };

  const onMouseMove = (e: KonvaEventObject<PointerEvent>) => {
    const stage = e.target.getStage();
    if (!stage) return;
    if (panRef.current) {
      const vp = useEditor.getState().viewport;
      const dx = e.evt.clientX - panRef.current.x;
      const dy = e.evt.clientY - panRef.current.y;
      panRef.current = { x: e.evt.clientX, y: e.evt.clientY };
      setViewport({ ...vp, x: vp.x + dx, y: vp.y + dy });
      return;
    }
    const world = stage.getRelativePointerPosition();
    if (!world) return;
    setCursor(world);
    if (tool === 'wire') setHover(snapAt(world));
  };

  const onWheel = (e: KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = e.target.getStage();
    const pointer = stage?.getPointerPosition();
    if (!pointer) return;
    const vp = useEditor.getState().viewport;
    const factor = Math.exp(-e.evt.deltaY * 0.0015);
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, vp.scale * factor));
    const world = { x: (pointer.x - vp.x) / vp.scale, y: (pointer.y - vp.y) / vp.scale };
    setViewport({ scale, x: pointer.x - world.x * scale, y: pointer.y - world.y * scale });
  };

  const onContextMenu = (e: KonvaEventObject<PointerEvent>) => {
    e.evt.preventDefault();
    const d = draftRef.current;
    if (d) finishDraft(d.points, d.from, null);
  };

  // ------------------------------------------------------------ Dra-och-släpp från paletten
  const onDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes(SYMBOL_DND_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const onDrop = (e: React.DragEvent) => {
    const type = e.dataTransfer.getData(SYMBOL_DND_MIME);
    const stage = stageRef.current;
    if (!type || !stage) return;
    e.preventDefault();
    if (layers.symbols.locked || !layers.symbols.visible) return;
    stage.setPointersPositions(e.nativeEvent);
    const p = stage.getRelativePointerPosition();
    if (!p) return;
    addComponent(type, { x: snap(p.x, project.gridSize), y: snap(p.y, project.gridSize) });
    setTool('select');
  };

  // ------------------------------------------------------------ Callbacks till barn
  const selectComponent = useCallback(
    (id: string) => {
      if (useEditor.getState().tool === 'select') select({ kind: 'component', id });
    },
    [select],
  );
  const selectWire = useCallback(
    (id: string) => {
      if (useEditor.getState().tool === 'select') select({ kind: 'wire', id });
    },
    [select],
  );

  // ------------------------------------------------------------ Förhandsvisning av ledning
  let preview: number[] | null = null;
  if (draft) {
    const last = draft.points[draft.points.length - 1];
    const tail = hover ? orthoRoute(last, hover.pos, preferHorizontal(last, hover.pos, shift)) : [];
    preview = toFlat([...draft.points, ...tail]);
  }

  const cursor =
    panning
      ? 'grabbing'
      : tool === 'pan' || spaceDown
        ? 'grab'
        : tool === 'wire' || tool === 'pen'
          ? 'crosshair'
          : tool === 'erase'
            ? 'not-allowed'
            : 'default';

  const inkStrokes = pen.current ? [...pen.group, pen.current] : pen.group;

  return (
    <div
      ref={containerRef}
      className={`canvas-wrap${simRunning ? ' simulating' : ''}`}
      style={{ cursor }}
      onDragOver={onDragOver}
      onDrop={onDrop}
      {...pointerHandlers}
    >
      <Stage
        ref={stageRef}
        width={size.width}
        height={size.height}
        x={viewport.x}
        y={viewport.y}
        scaleX={viewport.scale}
        scaleY={viewport.scale}
        onPointerDown={onMouseDown}
        onPointerMove={onMouseMove}
        onMouseLeave={() => setHover(null)}
        onWheel={onWheel}
        onContextMenu={onContextMenu}
      >
        <Layer name="grid-layer" listening={false} visible={showGrid}>
          <Grid viewport={viewport} width={size.width} height={size.height} gridSize={project.gridSize} />
        </Layer>

        <Layer visible={layers.background.visible} listening={false}>
          {project.background && <BackgroundNode bg={project.background} />}
        </Layer>

        <Layer visible={layers.wiring.visible} listening={!layers.wiring.locked}>
          {simRunning && <SimWires project={project} part="glow" />}
          {project.wires.map((w) => (
            <WireShape
              key={w.id}
              wire={w}
              selected={selection?.kind === 'wire' && selection.id === w.id}
              onSelect={selectWire}
            />
          ))}
          {preview && (
            <Line
              name="ui-only"
              points={preview}
              stroke={CONDUCTORS[conductor].color}
              strokeWidth={WIRE_WIDTH}
              dash={[6, 4]}
              lineJoin="round"
              listening={false}
            />
          )}
          {simRunning && <SimWires project={project} part="flow" />}
        </Layer>

        <Layer visible={layers.symbols.visible} listening={!layers.symbols.locked}>
          {simRunning && <SimComps project={project} part="glow" />}
          {project.components.map((c) => {
            const def = SYMBOLS[c.type];
            if (!def) return null;
            return (
              <SymbolNode
                key={c.id}
                comp={c}
                def={def}
                gridSize={project.gridSize}
                selected={selection?.kind === 'component' && selection.id === c.id}
                draggable={tool === 'select' && !spaceDown}
                showTerminals={tool === 'wire'}
                onSelect={selectComponent}
                onDragStart={commit}
                onDragMove={moveComponent}
              />
            );
          })}
          {tool === 'wire' && hover && (
            <Circle
              name="ui-only"
              x={hover.pos.x}
              y={hover.pos.y}
              radius={hover.ref ? 7 : 3}
              stroke={hover.ref ? '#16a34a' : '#64748b'}
              strokeWidth={1.5}
              listening={false}
            />
          )}
          {simRunning && <SimComps project={project} part="hits" />}
        </Layer>

        <Layer listening={false}>
          <Group visible={layers.text.visible}>
          {layers.symbols.visible &&
            project.components.map((c) => {
              const text = componentLabel(c);
              if (!text) return null;
              const p = componentLabelPos(c);
              return <Text key={c.id} x={p.x} y={p.y - 3} text={text} fontSize={11} fontFamily={MONO} fill="#0f172a" />;
            })}
          {layers.symbols.visible &&
            showTerminalLabels &&
            viewport.scale >= 0.7 &&
            project.components.flatMap((c) => {
              const def = SYMBOLS[c.type];
              if (!def || def.terminals.length < 2) return [];
              return def.terminals.map((t) => {
                const p = transformPoint(c, t);
                const q = transformPoint(c, { x: t.x * 0.8, y: t.y * 0.8 + (t.y < 0 ? 6 : -6) });
                return (
                  <Text
                    key={`${c.id}:${t.id}`}
                    x={(p.x + q.x) / 2 + 3}
                    y={(p.y + q.y) / 2 - 4}
                    text={t.id}
                    fontSize={7.5}
                    fontFamily={MONO}
                    fill="#64748b"
                  />
                );
              });
            })}
          {layers.wiring.visible &&
            project.wires.map((w) => {
              const text = wireLabel(w);
              if (!text) return null;
              const p = wireLabelPos(w);
              return <Text key={w.id} x={p.x} y={p.y} text={text} fontSize={10} fontFamily={MONO} fill="#334155" />;
            })}
          </Group>
          {simRunning && <SimBadges project={project} scale={viewport.scale} />}

          {/* Bläck från pennan (visas tills skissen tolkats) */}
          {inkStrokes.map((s, i) => (
            <Line
              key={i}
              name="ui-only"
              points={toFlat(s)}
              stroke={pen.eraser && s === pen.current ? '#ef4444' : INK}
              strokeWidth={2.6 / viewport.scale}
              lineCap="round"
              lineJoin="round"
            />
          ))}
          {pen.fading.map((f) => (
            <FadeInk key={f.id} ink={f} width={2.6 / viewport.scale} onDone={pen.fadeDone} />
          ))}
        </Layer>
      </Stage>
      {pen.chooser && (
        <RecognitionChooser
          state={pen.chooser}
          viewport={viewport}
          onChoose={pen.choose}
          onClose={pen.closeChooser}
        />
      )}
      {!autoConvert && pen.group.length > 0 && !pen.chooser && (
        <button className="convert-now" onClick={pen.convertNow}>
          Omvandla skiss <kbd>Enter</kbd>
        </button>
      )}
    </div>
  );
}

function BackgroundNode({ bg }: { bg: BackgroundImage }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    const i = new window.Image();
    i.onload = () => setImg(i);
    i.src = bg.dataUrl;
  }, [bg.dataUrl]);
  if (!img) return null;
  return <KImage image={img} x={bg.x} y={bg.y} scaleX={bg.scale} scaleY={bg.scale} opacity={bg.opacity} />;
}

/** Omvandlat bläck tonas ut över den nya symbolen. */
function FadeInk({ ink, width, onDone }: { ink: FadingInk; width: number; onDone(id: number): void }) {
  const ref = useRef<Konva.Group>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const tween = new Konva.Tween({ node, duration: 0.45, opacity: 0, onFinish: () => onDone(ink.id) });
    tween.play();
    return () => tween.destroy();
  }, [ink.id, onDone]);
  return (
    <Group ref={ref} name="ui-only">
      {ink.strokes.map((s, i) => (
        <Line key={i} points={toFlat(s)} stroke={INK} strokeWidth={width} lineCap="round" lineJoin="round" />
      ))}
    </Group>
  );
}
