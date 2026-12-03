import Konva from 'konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Arc, Circle, Group, Label, Line, Rect, Tag, Text } from 'react-konva';
import { componentBounds } from '../model/geometry';
import type { Project } from '../model/types';
import { behaviorOf } from '../sim/behavior';
import type { Tone } from '../sim/engine';
import { useSim } from '../store/sim';

/**
 * Simuleringens visualisering på ritytan, uppdelad efter lager:
 *  - SimWires part="glow"  under ledningarna (spänningssatt fas/nolla)
 *  - SimWires part="flow"  över ledningarna (rinnande streck där ström går)
 *  - SimComps part="glow"  under symbolerna (ljus, värme, påverkad apparat)
 *  - SimComps part="hits"  över symbolerna (klickytor för brytare och knappar)
 *  - SimBadges             i textlagret (lägesetiketter)
 */

const MONO = 'JetBrains Mono, Cascadia Mono, Consolas, monospace';

export const TONE_COLOR: Record<Tone, string> = {
  on: '#16a34a',
  off: '#64748b',
  warn: '#d97706',
  fault: '#dc2626',
};

const WIRE_GLOW = { hot: '#ef4444', ret: '#3b82f6', short: '#dc2626' } as const;

/** Driver alla animerade noder (namn "flow", "spin" eller "blink") i gruppen med en enda animation. */
function useAnimated(ref: RefObject<Konva.Group | null>) {
  useEffect(() => {
    const g = ref.current;
    const layer = g?.getLayer();
    if (!g || !layer) return;
    const anim = new Konva.Animation((frame) => {
      if (!frame) return;
      const t = frame.time;
      g.find('.flow').forEach((n) => (n as Konva.Line).dashOffset(-t / 22));
      g.find('.spin').forEach((n) => n.rotation((t / 4) % 360));
      g.find('.blink').forEach((n) => n.opacity(0.35 + 0.35 * Math.sin(t / 90)));
    }, layer);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [ref]);
}

export function SimWires({ project, part }: { project: Project; part: 'glow' | 'flow' }) {
  const result = useSim((s) => s.result);
  const ref = useRef<Konva.Group>(null);
  useAnimated(ref);
  return (
    <Group ref={ref} listening={false} name="ui-only">
      {result &&
        project.wires.map((w) => {
          const ws = result.wires[w.id];
          if (!ws || ws.state === 'idle') return null;
          if (part === 'glow')
            return (
              <Line
                key={w.id}
                name={ws.state === 'short' ? 'blink' : undefined}
                points={w.points}
                stroke={WIRE_GLOW[ws.state]}
                strokeWidth={ws.state === 'ret' ? 7 : 9}
                opacity={ws.state === 'ret' ? 0.22 : 0.32}
                lineCap="round"
                lineJoin="round"
              />
            );
          if (!ws.flow) return null;
          return (
            <Line
              key={w.id}
              name="flow"
              points={w.points}
              stroke={ws.state === 'short' ? '#fff' : ws.state === 'hot' ? '#fde047' : '#bfdbfe'}
              strokeWidth={1.6}
              dash={[5, 9]}
              lineCap="round"
              lineJoin="round"
            />
          );
        })}
    </Group>
  );
}

export function SimComps({ project, part }: { project: Project; part: 'glow' | 'hits' }) {
  const result = useSim((s) => s.result);
  const ref = useRef<Konva.Group>(null);
  useAnimated(ref);

  // Släpp tryckknappar även om musen släpps utanför.
  useEffect(() => {
    if (part !== 'hits') return;
    const up = () => {
      const s = useSim.getState();
      for (const id of Object.keys(s.pressed)) s.release(id);
    };
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, [part]);

  if (!result) return <Group ref={ref} />;

  if (part === 'hits') {
    const setCursor = (e: KonvaEventObject<MouseEvent>, c: string) => {
      const el = e.target.getStage()?.container().parentElement;
      if (el) el.style.cursor = c;
    };
    return (
      <Group ref={ref} name="ui-only">
        {project.components.map((c) => {
          const cs = result.comps[c.id];
          if (!cs?.interactive) return null;
          const b = componentBounds(c);
          return (
            <Rect
              key={c.id}
              x={b.x - 6}
              y={b.y - 6}
              width={b.w + 12}
              height={b.h + 12}
              fill="rgba(0,0,0,0.001)"
              onPointerDown={(e) => {
                e.cancelBubble = true;
                useSim.getState().press(c.id);
              }}
              onPointerUp={() => useSim.getState().release(c.id)}
              onMouseEnter={(e) => setCursor(e, 'pointer')}
              onMouseLeave={(e) => {
                setCursor(e, '');
                useSim.getState().release(c.id);
              }}
            />
          );
        })}
      </Group>
    );
  }

  return (
    <Group ref={ref} listening={false} name="ui-only">
      {project.components.map((c) => {
        const cs = result.comps[c.id];
        if (!cs) return null;
        const b = componentBounds(c);
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        const look = behaviorOf(c.type)?.look;
        const color = TONE_COLOR[cs.tone];
        const nodes: ReactNode[] = [];
        if (cs.on && (look === 'light' || look === 'heat')) {
          const [core, mid] =
            look === 'light' ? ['rgba(253,224,71,0.95)', 'rgba(253,224,71,0.35)'] : ['rgba(251,146,60,0.9)', 'rgba(251,146,60,0.3)'];
          const r = Math.max(b.w, b.h) * 0.55 + 14;
          nodes.push(
            <Circle
              key="glow"
              x={cx}
              y={cy}
              radius={r}
              fillRadialGradientStartPoint={{ x: 0, y: 0 }}
              fillRadialGradientEndPoint={{ x: 0, y: 0 }}
              fillRadialGradientStartRadius={0}
              fillRadialGradientEndRadius={r}
              fillRadialGradientColorStops={[0, core, 0.45, mid, 1, 'rgba(253,224,71,0)']}
            />,
          );
        }
        if (cs.on && look === 'motor') {
          const r = Math.max(b.w, b.h) / 2 + 6;
          nodes.push(
            <Arc key="spin" name="spin" x={cx} y={cy} innerRadius={r} outerRadius={r + 3} angle={250} fill="#16a34a" opacity={0.75} />,
          );
        }
        if (cs.on && look === 'sound') {
          nodes.push(<Circle key="snd" name="blink" x={cx} y={cy} radius={Math.max(b.w, b.h) / 2 + 8} stroke="#d97706" strokeWidth={3} />);
        }
        if (cs.tone !== 'off' && look !== 'light' && look !== 'heat') {
          nodes.push(
            <Rect
              key="box"
              name={cs.tone === 'fault' ? 'blink' : undefined}
              x={b.x - 5}
              y={b.y - 5}
              width={b.w + 10}
              height={b.h + 10}
              cornerRadius={6}
              fill={color}
              opacity={cs.tone === 'on' ? 0.12 : 0.2}
              stroke={color}
              strokeWidth={1.2}
            />,
          );
        }
        return <Group key={c.id}>{nodes}</Group>;
      })}
    </Group>
  );
}

export function SimBadges({ project, scale }: { project: Project; scale: number }) {
  const result = useSim((s) => s.result);
  if (!result || scale < 0.45) return null;
  return (
    <Group listening={false} name="ui-only">
      {project.components.map((c) => {
        const cs = result.comps[c.id];
        if (!cs) return null;
        const b = componentBounds(c);
        return (
          <Label key={c.id} x={b.x - 5} y={b.y + b.h / 2}>
            <Tag
              fill={cs.tone === 'off' ? '#e2e8f0' : TONE_COLOR[cs.tone]}
              pointerDirection="right"
              pointerWidth={5}
              pointerHeight={8}
              cornerRadius={3}
            />
            <Text
              text={(cs.interactive ? '☝ ' : '') + cs.status}
              fontFamily={MONO}
              fontSize={8.5}
              fontStyle="bold"
              padding={3}
              fill={cs.tone === 'off' ? '#334155' : '#fff'}
            />
          </Label>
        );
      })}
    </Group>
  );
}
