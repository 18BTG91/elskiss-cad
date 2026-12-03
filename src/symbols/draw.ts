import type { Primitive } from '../model/types';

const rad = (deg: number) => (deg * Math.PI) / 180;

/**
 * Ritar symbolprimitiver på en vanlig 2D-kontext. Används både av Konva
 * (rityta) och av paletten (små HTML-canvas-ikoner).
 */
export interface DrawOptions {
  /** Symbolens rotation/spegling – används för att hålla text läsbar. */
  rotation?: number;
  mirrored?: boolean;
}

export const SYMBOL_FONT = 'Segoe UI, Arial, sans-serif';

export function drawPrimitives(
  c: CanvasRenderingContext2D,
  primitives: Primitive[],
  stroke: string,
  lineWidth = 2,
  opts: DrawOptions = {},
) {
  c.save();
  c.lineWidth = lineWidth;
  c.strokeStyle = stroke;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const p of primitives) {
    if (p.kind === 'text') {
      // Upphäv symbolens spegling och rotation lokalt så texten står rätt.
      c.save();
      c.translate(p.x, p.y);
      c.scale(opts.mirrored ? -1 : 1, 1);
      c.rotate(-rad(opts.rotation ?? 0));
      c.fillStyle = stroke;
      c.font = `${p.bold ? 'bold ' : ''}${p.size}px ${SYMBOL_FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(p.text, 0, p.dy ?? 0);
      c.restore();
      continue;
    }
    c.beginPath();
    c.setLineDash(p.kind === 'line' && p.dash ? p.dash : []);
    switch (p.kind) {
      case 'line':
        c.moveTo(p.points[0], p.points[1]);
        for (let i = 2; i < p.points.length; i += 2) c.lineTo(p.points[i], p.points[i + 1]);
        if (p.closed) c.closePath();
        break;
      case 'circle':
        c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        break;
      case 'arc':
        c.arc(p.x, p.y, p.r, rad(p.start), rad(p.end));
        break;
      case 'rect':
        c.rect(p.x, p.y, p.w, p.h);
        break;
    }
    if ('fill' in p && p.fill) {
      c.fillStyle = p.fill === 'solid' ? stroke : '#ffffff';
      c.fill();
    }
    c.stroke();
  }
  c.restore();
}
