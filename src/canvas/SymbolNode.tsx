import type { KonvaEventObject } from 'konva/lib/Node';
import { memo } from 'react';
import { Circle, Group, Rect, Shape } from 'react-konva';
import { snap } from '../model/geometry';
import type { ComponentInstance, SymbolDef } from '../model/types';
import { drawPrimitives } from '../symbols/draw';

interface Props {
  comp: ComponentInstance;
  def: SymbolDef;
  gridSize: number;
  selected: boolean;
  draggable: boolean;
  showTerminals: boolean;
  onSelect(id: string): void;
  onDragStart(): void;
  onDragMove(id: string, x: number, y: number): void;
}

export const SymbolNode = memo(function SymbolNode({
  comp,
  def,
  gridSize,
  selected,
  draggable,
  showTerminals,
  onSelect,
  onDragStart,
  onDragMove,
}: Props) {
  const b = def.bounds;

  const handleDragMove = (e: KonvaEventObject<DragEvent>) => {
    const node = e.target;
    const x = snap(node.x(), gridSize);
    const y = snap(node.y(), gridSize);
    node.position({ x, y });
    if (x !== comp.x || y !== comp.y) onDragMove(comp.id, x, y);
  };

  return (
    <Group
      x={comp.x}
      y={comp.y}
      rotation={comp.rotation}
      scaleX={comp.mirrored ? -1 : 1}
      draggable={draggable}
      onPointerDown={() => onSelect(comp.id)}
      onDragStart={onDragStart}
      onDragMove={handleDragMove}
    >
      {/* Osynlig träffyta – tunna linjer är svåra att träffa annars. */}
      <Rect x={b.x} y={b.y} width={b.w} height={b.h} fill="transparent" />
      <Shape
        listening={false}
        sceneFunc={(ctx) =>
          drawPrimitives(ctx._context, def.primitives, '#141a22', 2, {
            rotation: comp.rotation,
            mirrored: comp.mirrored,
          })
        }
      />
      {selected && (
        <Rect
          name="ui-only"
          x={b.x - 4}
          y={b.y - 4}
          width={b.w + 8}
          height={b.h + 8}
          stroke="#2563eb"
          strokeWidth={1}
          dash={[4, 3]}
          listening={false}
        />
      )}
      {(showTerminals || selected) &&
        def.terminals.map((t) => (
          <Circle
            key={t.id}
            name="ui-only"
            x={t.x}
            y={t.y}
            radius={3}
            fill="#fff"
            stroke="#e11d48"
            strokeWidth={1.2}
            listening={false}
          />
        ))}
    </Group>
  );
});
