import type { ConductorKind, Rotation } from '../model/types';

/**
 * Exempelkretsar som spelas upp på ritytan: varje symbol skissas fram
 * (orange bläck) och omvandlas, sedan dras ledningarna.
 */
export interface ExampleComponent {
  key: string;
  type: string;
  x: number;
  y: number;
  rotation?: Rotation;
  designation?: string;
  description?: string;
}

export interface ExampleWire {
  from: [string, string];
  /** Anslutning, eller fri ände i världskoordinater. */
  to: [string, string] | { x: number; y: number };
  conductor: ConductorKind;
  /** Vågrätt först (annars lodrätt först). */
  horizontalFirst?: boolean;
  label?: string;
}

export interface Example {
  id: string;
  label: string;
  detail: string;
  components: ExampleComponent[];
  wires: ExampleWire[];
}

export const EXAMPLES: Example[] = [
  {
    id: 'astro-plejd',
    label: 'Styrning (Astrour & Plejd)',
    detail: 'Säkring → elmätare → astrour → Plejd → fasadbelysning',
    components: [
      { key: 'F1', type: 'fuse', x: 0, y: 0, description: '10 A' },
      { key: 'P1', type: 'kwh_meter', x: 0, y: 140, description: 'kWh' },
      { key: 'T1', type: 'astro_clock', x: 160, y: 280, description: 'Astrour' },
      { key: 'U1', type: 'plejd', x: 380, y: 420, description: 'DIM-01' },
      { key: 'H1', type: 'lamp', x: 360, y: 560, description: 'Fasad' },
    ],
    wires: [
      { from: ['F1', '1'], to: { x: 0, y: -80 }, conductor: 'L', label: 'L1' },
      { from: ['F1', '2'], to: ['P1', '1'], conductor: 'L' },
      { from: ['P1', '2'], to: ['T1', 'L'], conductor: 'L' },
      { from: ['T1', 'ut'], to: ['U1', 'L'], conductor: 'L' },
      { from: ['U1', 'Lut'], to: ['H1', '1'], conductor: 'SW' },
      { from: ['H1', '2'], to: { x: 460, y: 600 }, conductor: 'N', horizontalFirst: false, label: 'N' },
    ],
  },
  {
    id: 'contactor',
    label: 'Kontaktor',
    detail: 'Motorstart med start/stopp och självhållning: 3-fas elmätare → MCB → kontaktor → motor 3~',
    components: [
      { key: 'P1', type: 'kwh_meter_3p', x: 0, y: -140, description: '3×63 A' },
      { key: 'F1', type: 'mcb_3p', x: 0, y: 0, description: 'C16' },
      { key: 'S2', type: 'push_nc', x: -260, y: 0, designation: 'S2', description: 'Stopp' },
      { key: 'S1', type: 'push_no', x: -260, y: 120, designation: 'S1', description: 'Start' },
      { key: 'KH', type: 'contact_no', x: -160, y: 120, designation: 'K1', description: 'Håll' },
      { key: 'K1', type: 'contactor_3p', x: 0, y: 200, designation: 'K1', description: '230V AC' },
      { key: 'M1', type: 'motor_3p', x: 40, y: 380, description: '2,2 kW' },
    ],
    wires: [
      { from: ['P1', '1'], to: { x: 0, y: -240 }, conductor: 'L', label: 'L1' },
      { from: ['P1', '3'], to: { x: 40, y: -240 }, conductor: 'L', label: 'L2' },
      { from: ['P1', '5'], to: { x: 80, y: -240 }, conductor: 'L', label: 'L3' },
      { from: ['P1', '7'], to: { x: 120, y: -240 }, conductor: 'N', label: 'N' },
      { from: ['P1', '2'], to: ['F1', '1'], conductor: 'L' },
      { from: ['P1', '4'], to: ['F1', '3'], conductor: 'L' },
      { from: ['P1', '6'], to: ['F1', '5'], conductor: 'L' },
      { from: ['F1', '2'], to: ['K1', '1'], conductor: 'L' },
      { from: ['F1', '4'], to: ['K1', '3'], conductor: 'L' },
      { from: ['F1', '6'], to: ['K1', '5'], conductor: 'L' },
      { from: ['S2', '11'], to: ['P1', '2'], conductor: 'L' },
      { from: ['S2', '12'], to: ['S1', '13'], conductor: 'SW' },
      { from: ['S1', '13'], to: ['KH', '13'], conductor: 'SW' },
      { from: ['S1', '14'], to: ['KH', '14'], conductor: 'SW' },
      { from: ['KH', '14'], to: ['K1', 'A1'], conductor: 'SW' },
      { from: ['K1', 'A2'], to: { x: -60, y: 300 }, conductor: 'N', label: 'N' },
      { from: ['K1', '2'], to: ['M1', 'U'], conductor: 'L', horizontalFirst: true },
      { from: ['K1', '4'], to: ['M1', 'V'], conductor: 'L' },
      { from: ['K1', '6'], to: ['M1', 'W'], conductor: 'L', horizontalFirst: true },
    ],
  },
  {
    id: 'basic',
    label: 'Grundkrets',
    detail: 'Batteri → brytare → resistor → lampa',
    components: [
      { key: 'G1', type: 'battery', x: 0, y: 60, description: '12 V' },
      { key: 'S1', type: 'contact_no', x: 100, y: -20, rotation: 90, designation: 'S1' },
      { key: 'R1', type: 'resistor', x: 260, y: -20, rotation: 90, description: '470 Ω' },
      { key: 'H1', type: 'lamp', x: 360, y: 60, description: '12 V 5 W' },
    ],
    wires: [
      { from: ['G1', '+'], to: ['S1', '14'], conductor: 'L' },
      { from: ['S1', '13'], to: ['R1', '2'], conductor: 'L' },
      { from: ['R1', '1'], to: ['H1', '1'], conductor: 'L', horizontalFirst: true },
      { from: ['H1', '2'], to: ['G1', '−'], conductor: 'N' },
    ],
  },
];
