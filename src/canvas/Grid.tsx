import { Shape } from 'react-konva';
import type { Viewport } from '../store/editor';

interface Props {
  viewport: Viewport;
  width: number;
  height: number;
  gridSize: number;
}

/**
 * Oändligt rutnät: ritar bara linjerna inom synligt område. Vid utzoomning
 * glesas rutnätet ut (×5) så att det aldrig blir tätare än ~8 px.
 */
export function Grid({ viewport, width, height, gridSize }: Props) {
  return (
    <Shape
      listening={false}
      perfectDrawEnabled={false}
      sceneFunc={(ctx) => {
        const c = ctx._context;
        const { x, y, scale } = viewport;
        const x0 = -x / scale;
        const y0 = -y / scale;
        const x1 = (width - x) / scale;
        const y1 = (height - y) / scale;

        let step = gridSize;
        while (step * scale < 8) step *= 5;
        const major = step * 5;

        const drawLines = (s: number, color: string) => {
          c.beginPath();
          for (let gx = Math.floor(x0 / s) * s; gx <= x1; gx += s) {
            c.moveTo(gx, y0);
            c.lineTo(gx, y1);
          }
          for (let gy = Math.floor(y0 / s) * s; gy <= y1; gy += s) {
            c.moveTo(x0, gy);
            c.lineTo(x1, gy);
          }
          c.strokeStyle = color;
          c.lineWidth = 1 / scale;
          c.stroke();
        };

        drawLines(step, '#eef1f5');
        drawLines(major, '#d9dee6');

        // Origo-axlar
        c.beginPath();
        c.moveTo(0, y0);
        c.lineTo(0, y1);
        c.moveTo(x0, 0);
        c.lineTo(x1, 0);
        c.strokeStyle = '#b9c3d1';
        c.lineWidth = 1 / scale;
        c.stroke();
      }}
    />
  );
}
