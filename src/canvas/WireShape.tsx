import { memo } from 'react';
import { Circle, Group, Line } from 'react-konva';
import { CONDUCTORS } from '../model/conductors';
import type { Wire } from '../model/types';

interface Props {
  wire: Wire;
  selected: boolean;
  onSelect(id: string): void;
}

export const WIRE_WIDTH = 2.5;

export const WireShape = memo(function WireShape({ wire, selected, onSelect }: Props) {
  const style = CONDUCTORS[wire.conductor];
  const n = wire.points.length;
  const ends = [
    wire.from && { x: wire.points[0], y: wire.points[1] },
    wire.to && { x: wire.points[n - 2], y: wire.points[n - 1] },
  ].filter(Boolean) as { x: number; y: number }[];

  return (
    <Group onPointerDown={() => onSelect(wire.id)}>
      {selected && (
        <Line
          name="ui-only"
          points={wire.points}
          stroke="#2563eb"
          opacity={0.3}
          strokeWidth={10}
          lineCap="round"
          lineJoin="round"
          listening={false}
        />
      )}
      <Line
        points={wire.points}
        stroke={style.color}
        strokeWidth={WIRE_WIDTH}
        hitStrokeWidth={12}
        lineCap="round"
        lineJoin="round"
      />
      {style.stripe && (
        <Line
          points={wire.points}
          stroke={style.stripe}
          strokeWidth={WIRE_WIDTH}
          dash={[10, 10]}
          lineJoin="round"
          listening={false}
        />
      )}
      {ends.map((p, i) => (
        <Circle key={i} x={p.x} y={p.y} radius={2.5} fill={style.stripe ?? style.color} listening={false} />
      ))}
    </Group>
  );
});
