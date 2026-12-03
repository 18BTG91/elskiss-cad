import type Konva from 'konva';
import { CONDUCTORS } from '../model/conductors';
import {
  componentLabel,
  componentLabelPos,
  contentBounds,
  wireLabel,
  wireLabelPos,
} from '../model/geometry';
import { parseProject } from '../model/project';
import type { ComponentInstance, Primitive, Project } from '../model/types';
import { SYMBOLS } from '../symbols/library';

const MARGIN = 40;

const safeName = (name: string) => name.trim().replace(/[^\p{L}\p{N}_-]+/gu, '_') || 'ritning';

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------- JSON

export function saveProjectFile(project: Project) {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  download(blob, `${safeName(project.name)}.elskiss.json`);
}

export async function openProjectFile(file: File): Promise<Project> {
  return parseProject(await file.text());
}

// ---------------------------------------------------------------- PNG

/**
 * Renderar innehållet i Konva-scenen i hög upplösning (standard 3 px per
 * världsenhet) utan rutnät och markeringar, på vit bakgrund.
 */
export async function exportPNG(stage: Konva.Stage, project: Project, pxPerUnit = 3) {
  const b = contentBounds(project);
  if (!b) throw new Error('Ritningen är tom – inget att exportera.');

  const s = stage.scaleX();
  const w = b.w + MARGIN * 2;
  const h = b.h + MARGIN * 2;
  // Begränsa till ~16k px per sida (webbläsarens canvasgräns).
  const ratio = Math.min(pxPerUnit, 16000 / w, 16000 / h);

  const hidden = [...stage.find('.grid-layer'), ...stage.find('.ui-only')].filter((n) => n.visible());
  hidden.forEach((n) => n.hide());
  let canvas: HTMLCanvasElement;
  try {
    canvas = stage.toCanvas({
      x: stage.x() + (b.x - MARGIN) * s,
      y: stage.y() + (b.y - MARGIN) * s,
      width: w * s,
      height: h * s,
      pixelRatio: ratio / s,
    });
  } finally {
    hidden.forEach((n) => n.show());
  }

  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(canvas, 0, 0);
  const blob = await new Promise<Blob | null>((r) => out.toBlob(r, 'image/png'));
  if (!blob) throw new Error('Kunde inte skapa PNG.');
  download(blob, `${safeName(project.name)}.png`);
}

// ---------------------------------------------------------------- SVG

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const fillAttr = (fill: 'white' | 'solid' | undefined) =>
  fill === 'solid' ? '#141a22' : fill === 'white' ? '#ffffff' : 'none';

function primitiveToSVG(p: Primitive, c: Pick<ComponentInstance, 'rotation' | 'mirrored'>): string {
  switch (p.kind) {
    case 'text': {
      // Samma upphävning av rotation/spegling som på canvas.
      const t = `translate(${p.x} ${p.y}) scale(${c.mirrored ? -1 : 1} 1) rotate(${-c.rotation})`;
      return `<text transform="${t}" y="${p.dy ?? 0}" font-size="${p.size}"${p.bold ? ' font-weight="bold"' : ''} text-anchor="middle" dominant-baseline="central" fill="#141a22" stroke="none">${esc(p.text)}</text>`;
    }
    case 'line': {
      const pts = [];
      for (let i = 0; i < p.points.length; i += 2) pts.push(`${p.points[i]},${p.points[i + 1]}`);
      const tag = p.closed ? 'polygon' : 'polyline';
      const dash = p.dash ? ` stroke-dasharray="${p.dash.join(' ')}"` : '';
      return `<${tag} points="${pts.join(' ')}" fill="${fillAttr(p.fill)}"${dash}/>`;
    }
    case 'circle':
      return `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${fillAttr(p.fill)}"/>`;
    case 'rect':
      return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${fillAttr(p.fill)}"/>`;
    case 'arc': {
      const a0 = (p.start * Math.PI) / 180;
      const a1 = (p.end * Math.PI) / 180;
      const x0 = p.x + p.r * Math.cos(a0);
      const y0 = p.y + p.r * Math.sin(a0);
      const x1 = p.x + p.r * Math.cos(a1);
      const y1 = p.y + p.r * Math.sin(a1);
      const large = (((p.end - p.start) % 360) + 360) % 360 > 180 ? 1 : 0;
      return `<path d="M${x0} ${y0} A${p.r} ${p.r} 0 ${large} 1 ${x1} ${y1}" fill="none"/>`;
    }
  }
}

/** Ren funktion: projekt → SVG-text (vektorgrafik, skalbar, bra underlag för PDF). */
export function projectToSVG(project: Project): string {
  const b = contentBounds(project) ?? { x: 0, y: 0, w: 400, h: 300 };
  const vb = { x: b.x - MARGIN, y: b.y - MARGIN, w: b.w + MARGIN * 2, h: b.h + MARGIN * 2 };
  const visible = (id: string) => project.layers.find((l) => l.id === id)?.visible !== false;
  const out: string[] = [];

  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" width="${vb.w}" height="${vb.h}">`,
    `<title>${esc(project.name)}</title>`,
    `<rect x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}" fill="#ffffff"/>`,
  );

  const bg = project.background;
  if (bg && visible('background')) {
    out.push(
      `<g id="planritning"><image href="${bg.dataUrl}" x="${bg.x}" y="${bg.y}" width="${bg.width * bg.scale}" height="${bg.height * bg.scale}" opacity="${bg.opacity}"/></g>`,
    );
  }

  if (visible('wiring')) {
    out.push('<g id="eldragning" fill="none" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">');
    for (const w of project.wires) {
      const style = CONDUCTORS[w.conductor];
      const pts = [];
      for (let i = 0; i < w.points.length; i += 2) pts.push(`${w.points[i]},${w.points[i + 1]}`);
      out.push(`<polyline points="${pts.join(' ')}" stroke="${style.color}"/>`);
      if (style.stripe) {
        out.push(`<polyline points="${pts.join(' ')}" stroke="${style.stripe}" stroke-dasharray="10 10" stroke-linecap="butt"/>`);
      }
    }
    out.push('</g>');
  }

  if (visible('symbols')) {
    out.push('<g id="symboler" stroke="#141a22" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" font-family="Segoe UI, Arial, sans-serif">');
    for (const c of project.components) {
      const def = SYMBOLS[c.type];
      if (!def) continue;
      const t = `translate(${c.x} ${c.y}) rotate(${c.rotation})${c.mirrored ? ' scale(-1 1)' : ''}`;
      out.push(`<g transform="${t}" data-designation="${esc(c.props.designation)}">`);
      out.push(...def.primitives.map((p) => primitiveToSVG(p, c)));
      out.push('</g>');
    }
    out.push('</g>');
  }

  if (visible('text')) {
    out.push('<g id="text" font-family="Segoe UI, Arial, sans-serif">');
    if (visible('symbols')) {
      for (const c of project.components) {
        const text = componentLabel(c);
        if (!text) continue;
        const p = componentLabelPos(c);
        out.push(`<text x="${p.x}" y="${p.y + 10}" font-size="11" fill="#0f172a">${esc(text)}</text>`);
      }
    }
    if (visible('wiring')) {
      for (const w of project.wires) {
        const text = wireLabel(w);
        if (!text) continue;
        const p = wireLabelPos(w);
        out.push(`<text x="${p.x}" y="${p.y + 9}" font-size="10" fill="#334155">${esc(text)}</text>`);
      }
    }
    out.push('</g>');
  }

  out.push('</svg>');
  return out.join('\n');
}

export function exportSVG(project: Project) {
  const blob = new Blob([projectToSVG(project)], { type: 'image/svg+xml' });
  download(blob, `${safeName(project.name)}.svg`);
}

// ---------------------------------------------------------------- Bakgrundsbild

export function readImageFile(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Kunde inte läsa filen.'));
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => resolve({ dataUrl, width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error('Filen är ingen giltig bild.'));
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
