import type { SymbolCategory, SymbolDef } from '../model/types';
import { CONTROL_SYMBOLS } from './control';
import { PLAN_SYMBOLS } from './plan';
import { SCHEMA_SYMBOLS } from './schema';

/**
 * Symbolbibliotek (förenklade IEC 60617-symboler), uppdelat per område:
 *  - plan.ts     installationsritningar (uttag, brytare, belysning, apparater, tele/larm)
 *  - schema.ts   central & skydd, kraft/mätning/energi, komponenter
 *  - control.ts  styr & automation (kontaktorer, reläer, tidur, Plejd …)
 *
 * Typnamnen (`type`) sparas i projektfiler – byt aldrig namn på en befintlig typ.
 */

export const SYMBOL_LIST: SymbolDef[] = [...PLAN_SYMBOLS, ...SCHEMA_SYMBOLS, ...CONTROL_SYMBOLS];

export const SYMBOLS: Record<string, SymbolDef> = Object.fromEntries(SYMBOL_LIST.map((s) => [s.type, s]));

/** Kategorier i palettens ordning. */
export const CATEGORY_LABELS: Record<SymbolCategory, string> = {
  outlets: 'Uttag & anslutning',
  switches: 'Brytare & givare',
  lighting: 'Belysning',
  equipment: 'Apparater & värme',
  comms: 'Tele, data & larm',
  central: 'Central & skydd',
  power: 'Kraft, mätning & energi',
  control: 'Styr & automation',
  components: 'Komponenter',
};
