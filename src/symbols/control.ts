import type { Primitive, SymbolDef, TerminalDef } from '../model/types';
import {
  arc,
  circle,
  coil,
  coilTerminals,
  dashed,
  line,
  ncContact,
  noContact,
  poles,
  poly,
  rect,
  sun,
  sym,
  term,
  text,
} from './helpers';

/** Kontaktor med n huvudkontakter (1-2, 3-4, 5-6 …) och spole till vänster. */
function contactor(n: number): SymbolDef {
  const p = poles(n);
  return sym({
    type: `contactor_${n}p`,
    name: `Kontaktor ${n}-pol`,
    category: 'control',
    prefix: 'Q',
    primitives: [...coil(-60), ...p.xs.flatMap((x) => noContact(x, true)), dashed(-50, 0, p.last - 6, 0)],
    terminals: [...coilTerminals(-60), ...p.terminals],
    description: '230 V AC, 25 A',
  });
}

/** Modulapparat (DIN-skena): låda med L/N in överst och utgångar nederst. */
function moduleBox(
  type: string,
  name: string,
  inner: Primitive[],
  outputs: TerminalDef[],
  description: string,
): SymbolDef {
  return sym({
    type,
    name,
    category: 'control',
    prefix: 'K',
    primitives: [
      line(-20, -40, -20, -20),
      line(20, -40, 20, -20),
      ...outputs.map((t) => line(t.x, 20, t.x, 40)),
      rect(-30, -20, 60, 40, 'white'),
      ...inner,
    ],
    terminals: [term('L', -20, -40), term('N', 20, -40), ...outputs],
    description,
  });
}

/** Kontakt med manöverdon: NO/NC + streckad länk till vänster + don ritat vid x = -20. */
function actuated(
  type: string,
  name: string,
  kind: 'no' | 'nc',
  actuator: Primitive[],
  prefix = 'S',
): SymbolDef {
  const contact = kind === 'no' ? noContact(0) : ncContact(0);
  const from = kind === 'no' ? -6 : 6; // armens mittpunkt
  const y = kind === 'no' ? 1 : -1;
  return sym({
    type,
    name,
    category: 'control',
    prefix,
    primitives: [...contact, dashed(from, y, -16, y), ...actuator.map((p) => shiftY(p, y))],
    terminals: kind === 'no' ? [term('13', 0, -40), term('14', 0, 40)] : [term('11', 0, -40), term('12', 0, 40)],
  });
}

/** Flyttar en primitiv i y-led (för att lägga manöverdon på länkens höjd). */
function shiftY(p: Primitive, dy: number): Primitive {
  switch (p.kind) {
    case 'line':
      return { ...p, points: p.points.map((v, i) => (i % 2 ? v + dy : v)) };
    case 'rect':
    case 'circle':
    case 'arc':
    case 'text':
      return { ...p, y: p.y + dy };
  }
}

const UT = [term('ut', 0, 40)];
const PUSH = [line(-20, -6, -16, -6, -16, 6, -20, 6)];

export const CONTROL_SYMBOLS: SymbolDef[] = [
  contactor(1),
  contactor(2),
  contactor(3),
  contactor(4),
  sym({
    type: 'relay',
    name: 'Relä (växlande)',
    category: 'control',
    prefix: 'K',
    primitives: [
      ...coil(-60),
      line(0, 40, 0, 16), // 11 gemensam
      line(0, 16, -10, -18), // kontaktarm (vilar mot 12)
      line(-20, -40, -20, -18, -10, -18), // 12 brytande
      line(20, -40, 20, -16, 8, -16), // 14 slutande
      dashed(-50, 0, -5, 0),
    ],
    terminals: [...coilTerminals(-60), term('11', 0, 40), term('12', -20, -40), term('14', 20, -40)],
    description: '230 V AC',
  }),
  sym({
    type: 'timer_relay',
    name: 'Tidrelä',
    category: 'control',
    prefix: 'K',
    primitives: [
      ...coil(-60),
      text(-60, 0, 'Δt', 9, { bold: true }),
      ...noContact(0),
      arc(-10, 0, 5, 90, 270), // fördröjning ("fallskärm")
      dashed(-50, 0, -15, 0),
    ],
    terminals: [...coilTerminals(-60), term('15', 0, -40), term('18', 0, 40)],
    description: 'Tillslagsfördröjd, 0,1 s–10 h',
  }),
  sym({
    type: 'coil',
    name: 'Spole (relä/kontaktor)',
    category: 'control',
    prefix: 'K',
    primitives: coil(0),
    terminals: coilTerminals(0),
  }),
  moduleBox(
    'time_switch',
    'Kopplingsur (tidur)',
    [circle(0, 0, 12), line(0, 0, 0, -8), line(0, 0, 6, 0)],
    UT,
    'Veckour, 1 kanal',
  ),
  moduleBox('astro_clock', 'Astrour', [...sun(0, -5), text(0, 0, 'ASTRO', 8, { bold: true, dy: 12 })], UT, 'Tänd vid skymning, släck 23:00'),
  moduleBox(
    'plejd',
    'Plejd-modul',
    [text(0, 0, 'PLEJD', 10, { bold: true, dy: -5 }), text(0, 0, 'DIM / REL', 7, { dy: 8 })],
    [term('Lut', -20, 40), term('S', 20, 40)],
    'DIM-01',
  ),
  moduleBox(
    'stair_timer',
    'Trappautomat',
    [text(0, 0, 'TA', 11, { bold: true, dy: -5 }), text(0, 0, 'tid', 7, { dy: 9 })],
    [term('ut', -20, 40), term('S', 20, 40)],
    '3 min',
  ),
  moduleBox('daylight_relay', 'Skymningsrelä', [...sun(-9, -2), text(10, -2, 'lux', 8, { bold: true })], UT, '2–200 lux'),
  moduleBox(
    'impulse_relay',
    'Impulsrelä (vippa)',
    [text(0, 0, 'IMP', 10, { bold: true, dy: -5 }), poly(undefined, -8, 10, -4, 4, 0, 10, 4, 4, 8, 10)],
    [term('ut', -20, 40), term('S', 20, 40)],
    '16 A',
  ),
  moduleBox(
    'dimmer_module',
    'Dimmer (DIN)',
    [text(0, 0, 'DIM', 10, { bold: true, dy: -5 }), line(-10, 12, 10, 12, 10, 4, -10, 12)],
    [term('ut', -20, 40), term('S', 20, 40)],
    'LED 0–300 W',
  ),
  moduleBox(
    'smart_relay',
    'Smart relä (WiFi/Z-Wave)',
    [arc(0, 8, 6, 225, 315), arc(0, 8, 11, 225, 315), circle(0, 8, 1.5, 'solid'), text(0, 0, 'SMART', 7, { bold: true, dy: 13 })],
    [term('ut', -20, 40), term('S', 20, 40)],
    '',
  ),
  moduleBox(
    'load_guard',
    'Effektvakt / laststyrning',
    [text(0, 0, 'P>', 12, { bold: true, dy: -3 }), text(0, 0, 'kW', 7, { dy: 10 })],
    [term('ut', -20, 40), term('ut2', 20, 40)],
    '3-fas, 2 utgångar',
  ),
  sym({
    type: 'contact_no',
    name: 'Slutande kontakt (NO)',
    category: 'control',
    prefix: 'K',
    primitives: noContact(0),
    terminals: [term('13', 0, -40), term('14', 0, 40)],
  }),
  sym({
    type: 'contact_nc',
    name: 'Brytande kontakt (NC)',
    category: 'control',
    prefix: 'K',
    primitives: ncContact(0),
    terminals: [term('11', 0, -40), term('12', 0, 40)],
  }),
  sym({
    type: 'contact_co',
    name: 'Växlande kontakt (CO)',
    category: 'control',
    prefix: 'K',
    primitives: [
      line(0, 40, 0, 16),
      line(0, 16, -10, -18),
      line(-20, -40, -20, -18, -10, -18),
      line(20, -40, 20, -16, 8, -16),
    ],
    terminals: [term('11', 0, 40), term('12', -20, -40), term('14', 20, -40)],
  }),
  actuated('push_no', 'Tryckknapp (NO)', 'no', PUSH),
  actuated('push_nc', 'Tryckknapp (NC)', 'nc', PUSH),
  actuated('estop', 'Nödstopp', 'nc', [arc(-16, 0, 7, 90, 270), line(-16, -7, -16, 7)]),
  actuated('selector', 'Vridomkopplare', 'no', [line(-24, -6, -20, -6, -20, 6, -16, 6)]),
  actuated('limit_switch', 'Gränslägesbrytare', 'no', [poly(undefined, -16, 0, -24, -6, -24, 6)], 'B'),
  actuated('thermostat_contact', 'Termostatkontakt', 'nc', [text(-23, 0, 't°', 8, { bold: true })], 'B'),
  actuated('pressure_switch', 'Tryckvakt', 'no', [text(-21, 0, 'p', 10, { bold: true })], 'B'),
  actuated('level_switch', 'Nivåvakt', 'no', [line(-16, 0, -18, 0), circle(-22, 0, 4)], 'B'),
  actuated('float_switch', 'Flottörbrytare', 'nc', [line(-16, 0, -18, 0), circle(-22, 0, 4, 'solid')], 'B'),
  sym({
    type: 'timer_relay_off',
    name: 'Tidrelä (frånslagsfördröjd)',
    category: 'control',
    prefix: 'K',
    primitives: [
      ...coil(-60),
      text(-60, 0, 'Δt', 9, { bold: true }),
      ...noContact(0),
      arc(-20, 0, 5, 270, 450), // fördröjning åt andra hållet
      dashed(-50, 0, -15, 0),
    ],
    terminals: [...coilTerminals(-60), term('15', 0, -40), term('18', 0, 40)],
    description: 'Frånslagsfördröjd',
  }),
  moduleBox(
    'phase_monitor',
    'Fasvakt',
    [text(0, 0, 'FAS', 10, { bold: true, dy: -5 }), text(0, 0, 'L1 L2 L3', 6, { dy: 8 })],
    UT,
    '3×400 V',
  ),
  moduleBox(
    'voltage_relay',
    'Spänningsvakt',
    [text(0, 0, 'U<>', 10, { bold: true, dy: -3 }), text(0, 0, 'V', 7, { dy: 10 })],
    UT,
    '230 V ±10 %',
  ),
  moduleBox(
    'din_thermostat',
    'Termostat (DIN)',
    [text(0, 0, 't°', 12, { bold: true, dy: -3 }), text(0, 0, 'TERM', 6, { dy: 10 })],
    UT,
    '5–60 °C',
  ),
  moduleBox(
    'knx_actuator',
    'KNX-aktor',
    [text(0, 0, 'KNX', 10, { bold: true, dy: -5 }), text(0, 0, 'aktor', 7, { dy: 8 })],
    [term('ut', -20, 40), term('bus', 20, 40)],
    '4 kanaler',
  ),
  moduleBox(
    'dali_gateway',
    'DALI-styrning',
    [text(0, 0, 'DALI', 10, { bold: true, dy: -5 }), text(0, 0, 'gateway', 6, { dy: 8 })],
    [term('DA+', -20, 40), term('DA-', 20, 40)],
    '64 adresser',
  ),
  moduleBox(
    'soft_starter',
    'Mjukstartare',
    [text(0, 0, 'SOFT', 9, { bold: true, dy: -5 }), line(-10, 12, 10, 4)],
    UT,
    '',
  ),
];
