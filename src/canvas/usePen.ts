import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { orthoRoute, simplify, snap, terminalWorld, toFlat, transformPoint } from '../model/geometry';
import type { Rotation, Vec2 } from '../model/types';
import { EXAMPLES } from '../ink/examples';
import {
  boundsOfPoints,
  classifyStroke,
  distToRect,
  findHits,
  orthogonalizeWire,
  type SnapResult,
} from '../ink/gestures';
import { learnTemplate, primitiveStrokes, recognize, type Candidate } from '../ink/recognizer';
import { SKETCH_BY_TYPE } from '../ink/sketches';
import { getLayer, useEditor } from '../store/editor';
import { useSim } from '../store/sim';
import { useUi } from '../store/ui';
import { SYMBOLS } from '../symbols/library';

/** Under denna säkerhet placeras ingenting – användaren får välja. */
export const MIN_CONFIDENCE = 0.6;
/** Ett nytt drag längre bort än så här från väntande skiss tolkar den först. */
const FAR = 40;

export interface ChooserState {
  /** Var väljaren visas (världskoordinater). */
  anchor: Vec2;
  /** Skissens mittpunkt – symbolen centreras här. */
  center: Vec2;
  /** Den placerade komponenten, eller null om tolkningen var för osäker. */
  componentId: string | null;
  candidates: Candidate[];
  /** Skissen – sparas som mall om användaren korrigerar. */
  ink: Vec2[][];
}

/** Bläck som tonas ut när det omvandlats till symbol eller ledning. */
export interface FadingInk {
  id: number;
  strokes: Vec2[][];
}

/** Origo för en symbol så att dess (roterade) ram centreras på skissen. */
function placement(type: string, rotation: Rotation, center: Vec2, grid: number): Vec2 {
  const b = SYMBOLS[type].bounds;
  const off = transformPoint({ x: 0, y: 0, rotation, mirrored: false }, { x: b.x + b.w / 2, y: b.y + b.h / 2 });
  return { x: snap(center.x - off.x, grid), y: snap(center.y - off.y, grid) };
}

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/**
 * Pennstöd för ritytan.
 *  - Penna (pointerType "pen") ritar alltid bläck, oavsett verktyg.
 *  - Mus/finger ritar bläck när verktyget "Rita skiss" är valt.
 *  - Verktyget "Ta bort" och pennans suddände raderar det de passerar.
 *  - Under ett penndrag ignoreras fingrar (handflatsskydd).
 */
export function usePen(containerRef: RefObject<HTMLDivElement | null>, snapAt: (p: Vec2) => SnapResult) {
  const [group, setGroupState] = useState<Vec2[][]>([]);
  const [current, setCurrent] = useState<Vec2[] | null>(null);
  const [eraser, setEraser] = useState(false);
  const [chooser, setChooser] = useState<ChooserState | null>(null);
  const [fading, setFading] = useState<FadingInk[]>([]);
  const groupRef = useRef<Vec2[][]>([]);
  const currentRef = useRef<Vec2[] | null>(null);
  const pointerRef = useRef<number | null>(null);
  const eraserRef = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const fadeId = useRef(1);
  const playToken = useRef(0);
  const pointerTypeRef = useRef<string | null>(null);

  const setGroup = (g: Vec2[][]) => {
    groupRef.current = g;
    setGroupState(g);
  };

  const fadeOut = useCallback((strokes: Vec2[][]) => {
    const id = fadeId.current++;
    setFading((f) => [...f, { id, strokes }]);
  }, []);
  const fadeDone = useCallback((id: number) => setFading((f) => f.filter((x) => x.id !== id)), []);

  const toWorld = (e: { clientX: number; clientY: number }): Vec2 => {
    const r = containerRef.current!.getBoundingClientRect();
    const vp = useEditor.getState().viewport;
    return { x: (e.clientX - r.left - vp.x) / vp.scale, y: (e.clientY - r.top - vp.y) / vp.scale };
  };

  const erase = (stroke: Vec2[], mode: 'area' | 'path') => {
    const st = useEditor.getState();
    const hits = findHits(st.project, stroke, mode, st.viewport.scale);
    st.deleteObjects(hits.componentIds, hits.wireIds);
  };

  /** Tolkar väntande skiss: ledningar, eller en symbol via igenkänningen. */
  const processGroup = useCallback(() => {
    window.clearTimeout(timer.current);
    const g = groupRef.current;
    if (!g.length) return;
    setGroup([]);
    const st = useEditor.getState();
    const { gridSize } = st.project;
    const scale = st.viewport.scale;

    if (g.every((s) => classifyStroke(s, scale) === 'wire')) {
      if (getLayer(st.project, 'wiring').locked) return;
      for (const s of g) {
        const w = orthogonalizeWire(s, snapAt, gridSize, scale);
        if (w.points.length >= 2) {
          useEditor.getState().addWire({ points: toFlat(w.points), from: w.from, to: w.to, conductor: st.conductor });
        }
      }
      fadeOut(g);
      return;
    }

    const candidates = recognize(g);
    if (!candidates.length) return;
    const b = boundsOfPoints(g.flat());
    const center = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const best = candidates[0];
    const canPlace = !getLayer(st.project, 'symbols').locked && best.confidence >= MIN_CONFIDENCE;
    const componentId = canPlace
      ? st.addComponent(best.type, placement(best.type, best.rotation, center, gridSize), best.rotation)
      : null;
    if (componentId) fadeOut(g);
    else setGroup(g); // behåll skissen synlig tills användaren valt
    setChooser({ anchor: { x: b.x + b.w, y: b.y }, center, componentId, candidates: candidates.slice(0, 6), ink: g });
  }, [snapAt, fadeOut]);

  /** Användaren valde ett annat alternativ: byt symbol och lär in skissen. */
  const choose = useCallback(
    (c: Candidate) => {
      const ch = chooser;
      if (!ch) return;
      const st = useEditor.getState();
      const pos = placement(c.type, c.rotation, ch.center, st.project.gridSize);
      if (ch.componentId && st.project.components.some((x) => x.id === ch.componentId)) {
        st.changeComponentType(ch.componentId, c.type, c.rotation, pos);
      } else {
        st.addComponent(c.type, pos, c.rotation);
        fadeOut(ch.ink);
        setGroup([]);
      }
      learnTemplate(ch.ink, c.type, c.rotation);
      useUi.getState().toast(`${SYMBOLS[c.type]?.name ?? c.type} – inlärd`, 'Din skiss känns igen nästa gång.');
      setChooser(null);
    },
    [chooser, fadeOut],
  );

  const closeChooser = useCallback(() => {
    if (chooser && !chooser.componentId) setGroup([]);
    setChooser(null);
  }, [chooser]);

  // ---------------------------------------------------------------- Exempeluppspelning

  const playExample = useCallback(
    async (exampleId: string) => {
      const ex = EXAMPLES.find((e) => e.id === exampleId);
      if (!ex) return;
      const token = ++playToken.current;
      const alive = () => playToken.current === token;
      window.clearTimeout(timer.current);
      setGroup([]);
      setChooser(null);

      const st = useEditor.getState();
      st.deleteObjects(
        st.project.components.map((c) => c.id),
        st.project.wires.map((w) => w.id),
      );
      useUi.getState().toast(`Skissar ${ex.label}…`, ex.detail);

      // Centrera vyn på exemplet och zooma ut om det inte får plats (mobil).
      const free = ex.wires.flatMap((w) => (Array.isArray(w.to) ? [] : [w.to]));
      const xs = [...ex.components.map((c) => c.x), ...free.map((p) => p.x)];
      const ys = [...ex.components.map((c) => c.y), ...free.map((p) => p.y)];
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      const { canvasSize } = useEditor.getState();
      const spanX = Math.max(...xs) - Math.min(...xs) + 200; // + symbolbredd och etiketter
      const spanY = Math.max(...ys) - Math.min(...ys) + 140;
      const scale = Math.max(0.3, Math.min(1, canvasSize.width / spanX, canvasSize.height / spanY));
      useEditor.getState().setViewport({ x: canvasSize.width / 2 - cx * scale, y: canvasSize.height / 2 - cy * scale, scale });

      const ids = new Map<string, string>();
      for (const c of ex.components) {
        if (!alive()) return;
        const rotation = c.rotation ?? 0;
        const prims = SKETCH_BY_TYPE[c.type]?.variants[0] ?? SYMBOLS[c.type].primitives;
        const strokes = prims
          .flatMap(primitiveStrokes)
          .filter((s) => s.length > 1)
          .map((s) => s.map((p) => transformPoint({ x: c.x, y: c.y, rotation, mirrored: false }, p)));
        // Rita fram skissen drag för drag.
        const total = strokes.reduce((n, s) => n + s.length, 0);
        const steps = 14;
        for (let k = 1; k <= steps; k++) {
          if (!alive()) return;
          let budget = Math.ceil((total * k) / steps);
          const partial: Vec2[][] = [];
          for (const s of strokes) {
            if (budget <= 0) break;
            partial.push(s.slice(0, Math.max(1, budget)));
            budget -= s.length;
          }
          setGroup(partial);
          await sleep(22);
        }
        await sleep(120);
        if (!alive()) return;
        setGroup([]);
        fadeOut(strokes);
        const s2 = useEditor.getState();
        const id = s2.addComponent(c.type, { x: c.x, y: c.y }, rotation);
        if (id) {
          ids.set(c.key, id);
          s2.setComponentProps(id, {
            ...(c.designation ? { designation: c.designation } : {}),
            ...(c.description !== undefined ? { description: c.description } : {}),
          });
        }
        await sleep(90);
      }

      for (const w of ex.wires) {
        if (!alive()) return;
        const s3 = useEditor.getState();
        const comp = (key: string) => s3.project.components.find((x) => x.id === ids.get(key));
        const fromComp = comp(w.from[0]);
        const a = fromComp && terminalWorld(fromComp, w.from[1]);
        if (!fromComp || !a) continue;
        let b: Vec2 | null;
        let to = null;
        if (Array.isArray(w.to)) {
          const toComp = comp(w.to[0]);
          b = toComp ? terminalWorld(toComp, w.to[1]) : null;
          if (toComp && b) to = { componentId: toComp.id, terminalId: w.to[1] };
        } else {
          b = w.to;
        }
        if (!b) continue;
        const pts = simplify([a, ...orthoRoute(a, b, w.horizontalFirst ?? false)]);
        setGroup([pts]);
        await sleep(110);
        setGroup([]);
        const wireId = s3.addWire({
          points: toFlat(pts),
          from: { componentId: fromComp.id, terminalId: w.from[1] },
          to,
          conductor: w.conductor,
        });
        if (w.label) useEditor.getState().setWire(wireId, { label: w.label }, false);
      }
      useEditor.getState().select(null);
      if (alive()) useUi.getState().toast(`${ex.label} klar`, `${ex.components.length} komponenter, ${ex.wires.length} ledningar – tryck ⚡ Simulera (S) för att se den fungera`);
    },
    [fadeOut],
  );

  const exampleRequest = useUi((s) => s.exampleRequest);
  useEffect(() => {
    if (!exampleRequest) return;
    useUi.getState().playExample(null);
    void playExample(exampleRequest);
  }, [exampleRequest, playExample]);

  // ---------------------------------------------------------------- Pekarhändelser

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest?.('.ink-chooser')) return;
    // Handflatsskydd: fingrar ignoreras medan pennan ritar.
    if (pointerRef.current !== null) {
      if (e.pointerType === 'touch') {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    const tool = useEditor.getState().tool;
    // I simuleringen manövrerar pennan brytare i stället för att rita.
    if (useSim.getState().running && tool === 'select') return;
    const ink = e.pointerType === 'pen' || ((tool === 'pen' || tool === 'erase') && e.button === 0);
    if (!ink) return;
    // Konva ska inte se händelsen; preventDefault stoppar även emulerade mushändelser.
    e.preventDefault();
    e.stopPropagation();
    playToken.current++; // avbryt ev. exempeluppspelning
    try {
      containerRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* syntetiska händelser saknar riktig pekare */
    }
    pointerRef.current = e.pointerId;
    pointerTypeRef.current = e.pointerType;
    eraserRef.current = tool === 'erase' || e.button === 5 || (e.buttons & 32) !== 0;
    setEraser(eraserRef.current);
    if (chooser && !chooser.componentId) setGroup([]);
    setChooser(null);
    window.clearTimeout(timer.current);

    const p = toWorld(e);
    if (groupRef.current.length && distToRect(p, boundsOfPoints(groupRef.current.flat())) > FAR) processGroup();
    currentRef.current = [p];
    setCurrent([p]);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerRef.current === null) return;
    if (e.pointerId !== pointerRef.current) {
      if (e.pointerType === 'touch') e.stopPropagation();
      return;
    }
    e.stopPropagation();
    const cur = currentRef.current;
    if (!cur) return;
    const native = e.nativeEvent;
    const events = native.getCoalescedEvents?.() ?? [];
    for (const ev of events.length ? events : [native]) cur.push(toWorld(ev));
    setCurrent([...cur]);
    useEditor.getState().setCursor(cur[cur.length - 1]);
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerRef.current) return;
    e.stopPropagation();
    pointerRef.current = null;
    const stroke = currentRef.current;
    currentRef.current = null;
    setCurrent(null);
    setEraser(false);
    if (!stroke) return;

    if (eraserRef.current) {
      erase(stroke, 'path'); // ett klick räcker också
      return;
    }
    if (stroke.length < 2) return;
    const kind = classifyStroke(stroke, useEditor.getState().viewport.scale);
    if (kind === 'scribble') {
      setGroup([]);
      erase(stroke, 'area');
      return;
    }
    setGroup([...groupRef.current, stroke]);
    const { autoConvert, convertDelay } = useUi.getState();
    if (autoConvert) timer.current = window.setTimeout(processGroup, convertDelay);
  };

  // Esc: släng väntande skiss och stäng väljaren. Enter: tolka direkt.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
      if (e.key === 'Escape') {
        window.clearTimeout(timer.current);
        playToken.current++;
        setGroup([]);
        setChooser(null);
      } else if (e.key === 'Enter' && groupRef.current.length) {
        processGroup();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer.current);
    };
  }, [processGroup]);

  return {
    group,
    current,
    eraser,
    chooser,
    fading,
    fadeDone,
    closeChooser,
    choose,
    /** Avbryt pågående drag utan att tolka det (t.ex. när två fingrar börjar nypa). */
    cancelStroke: () => {
      if (pointerRef.current === null) return;
      pointerRef.current = null;
      currentRef.current = null;
      setCurrent(null);
      setEraser(false);
    },
    /** En riktig penna ritar just nu (då ignoreras fingrar – handflatsskydd). */
    penActive: () => pointerRef.current !== null && pointerTypeRef.current === 'pen',
    /** Omvandla väntande skiss nu (när autoomvandling är av). */
    convertNow: processGroup,
    handlers: {
      onPointerDownCapture: onPointerDown,
      onPointerMoveCapture: onPointerMove,
      onPointerUpCapture: onPointerUp,
      onPointerCancelCapture: onPointerUp,
    },
  };
}
