import type { Primitive, SymbolCategory, SymbolDef, TerminalDef } from '../model/types';
import {
  arc,
  arrow,
  arrowHead,
  circle,
  cross,
  dashed,
  leads,
  line,
  mcbPole,
  plainPole,
  poles,
  poly,
  rect,
  sym,
  term,
  text,
  TWO,
} from './helpers';

/**
 * Schemasymboler (IEC 60617, förenklade). Tvåpoliga apparater ritas lodrätt
 * med anslutning 1 i (0,-40) och 2 i (0,40); flerpoliga med 40 i delning.
 */

function two(
  type: string,
  name: string,
  category: SymbolCategory,
  prefix: string,
  primitives: Primitive[],
  description?: string,
  terminals: TerminalDef[] = TWO,
): SymbolDef {
  return sym({ type, name, category, prefix, primitives, terminals, description });
}

/** Jordfelsfunktion: mekanisk länk från (fromX,y) till låda med summaströmstransformator. */
const rcdBox = (fromX: number, boxX: number, y = 3): Primitive[] => [
  dashed(fromX, y, boxX, y),
  rect(boxX, y - 11, 18, 22, 'white'),
  circle(boxX + 9, y, 5),
];

// ---------------------------------------------------------------- Central & skydd

const p3 = poles(3);
const p4 = poles(4);

const central: SymbolDef[] = [
  two('fuse', 'Säkring', 'central', 'F', [line(0, -40, 0, 40), rect(-8, -20, 16, 40, 'white'), line(0, -20, 0, 20)], '10 A'),
  two('mcb', 'Dvärgbrytare (MCB)', 'central', 'F', mcbPole(0), 'C10'),
  sym({
    type: 'mcb_3p',
    name: 'Dvärgbrytare 3-pol',
    category: 'central',
    prefix: 'F',
    primitives: [...p3.xs.flatMap(mcbPole), dashed(-7, 2, p3.last - 7, 2)],
    terminals: p3.terminals,
    description: 'C16',
  }),
  two('rcd', 'Jordfelsbrytare (JFB)', 'central', 'F', [...plainPole(0), ...rcdBox(-6, 18)], '30 mA typ A'),
  sym({
    type: 'rcd_4p',
    name: 'Jordfelsbrytare 4-pol',
    category: 'central',
    prefix: 'F',
    primitives: [...p4.xs.flatMap(plainPole), ...rcdBox(-6, p4.last + 18)],
    terminals: p4.terminals,
    description: '40 A 30 mA typ A',
  }),
  two('rcbo', 'Personskyddsautomat (RCBO)', 'central', 'F', [...mcbPole(0), ...rcdBox(-7, 18, 2)], 'C10 30 mA'),
  sym({
    type: 'main_switch_3p',
    name: 'Huvudbrytare 3-pol',
    category: 'central',
    prefix: 'Q',
    primitives: [
      ...p3.xs.flatMap((x) => [...plainPole(x), line(x - 4, -16, x + 4, -16)]), // frånskiljarstreck
      dashed(-20, 3, p3.last - 6, 3),
      line(-26, -3, -20, -3, -20, 9, -14, 9), // vridmanöver
    ],
    terminals: p3.terminals,
    description: '63 A',
  }),
  sym({
    type: 'motor_protector',
    name: 'Motorskyddsbrytare',
    category: 'central',
    prefix: 'Q',
    primitives: [
      ...p3.xs.flatMap(mcbPole),
      dashed(-7, 2, p3.last + 12, 2),
      rect(p3.last + 12, -8, 22, 20, 'white'),
      text(p3.last + 23, 2, 'I>', 8, { bold: true }),
    ],
    terminals: p3.terminals,
    description: '4–6,3 A',
  }),
  two(
    'spd',
    'Överspänningsskydd (SPD)',
    'central',
    'F',
    [...leads(-20, 20), rect(-8, -20, 16, 40, 'white'), line(-12, 14, 12, -14, 16, -14)],
    'Typ 2',
  ),
  two('terminal_block', 'Kopplingsplint', 'central', 'X', [line(0, -40, 0, -4), circle(0, 0, 4, 'white'), line(0, 4, 0, 40)]),
  two(
    'earth',
    'Jord',
    'central',
    'X',
    [line(0, -20, 0, 0), line(-12, 0, 12, 0), line(-7, 5, 7, 5), line(-2, 10, 2, 10)],
    undefined,
    [term('1', 0, -20)],
  ),
  two(
    'protective_earth',
    'Skyddsjord (PE)',
    'central',
    'X',
    [circle(0, 4, 13, 'white'), line(0, -20, 0, 0), line(-8, 0, 8, 0), line(-5, 4, 5, 4), line(-2, 8, 2, 8)],
    undefined,
    [term('1', 0, -20)],
  ),
  two(
    'equipotential',
    'Potentialutjämning',
    'central',
    'X',
    [line(0, -20, 0, 0), poly(undefined, -10, 0, 10, 0, 0, 10)],
    undefined,
    [term('1', 0, -20)],
  ),
];

// ---------------------------------------------------------------- Kraft, mätning & energi

/** Rund maskin (motor/generator) med text och anslutningar i överkant. */
function machine(type: string, name: string, prefix: string, top: string, bottom: string, ids: string[]): SymbolDef {
  const xs = ids.length === 3 ? [-20, 0, 20] : [-20, 20];
  const legs = xs.map((x) => (x === 0 ? line(0, -40, 0, -16) : line(x, -40, x, -24, Math.sign(x) * 11.3, -11.3)));
  return sym({
    type,
    name,
    category: 'power',
    prefix,
    primitives: [
      ...legs,
      circle(0, 0, 16, 'white'),
      text(0, 0, top, 12, { bold: true, dy: -4 }),
      text(0, 0, bottom, 8, { dy: 8 }),
    ],
    terminals: ids.map((id, i) => term(id, xs[i], -40)),
  });
}

const meter = (type: string, name: string, letter: string) =>
  two(type, name, 'power', 'P', [...leads(-14, 14), circle(0, 0, 14, 'white'), text(0, 0, letter, 12, { bold: true })]);

/** Omvandlare: låda med diagonal och tecken i hörnen. */
const converter = (type: string, name: string, tl: string, br: string, ids: [string, string]) =>
  two(
    type,
    name,
    'power',
    'T',
    [
      ...leads(-20, 20),
      rect(-20, -20, 40, 40, 'white'),
      line(-20, 20, 20, -20),
      text(-9, -9, tl, 11, { bold: true }),
      text(9, 9, br, 11, { bold: true }),
    ],
    undefined,
    [term(ids[0], 0, -40), term(ids[1], 0, 40)],
  );

const power: SymbolDef[] = [
  two(
    'kwh_meter',
    'Elmätare (kWh)',
    'power',
    'P',
    [...leads(-20, 20), rect(-20, -20, 40, 40, 'white'), text(0, 0, 'kWh', 10, { bold: true })],
    'Direktmätt',
  ),
  meter('ammeter', 'Amperemeter', 'A'),
  meter('voltmeter', 'Voltmeter', 'V'),
  sym({
    type: 'current_transformer',
    name: 'Strömtransformator',
    category: 'power',
    prefix: 'T',
    primitives: [line(0, -40, 0, 40), circle(0, 0, 8), line(7, -4, 20, -4, 20, -20), line(7, 4, 20, 4, 20, 20)],
    terminals: [term('P1', 0, -40), term('P2', 0, 40), term('S1', 20, -20), term('S2', 20, 20)],
    description: '100/5 A',
  }),
  two(
    'transformer',
    'Transformator',
    'power',
    'T',
    [...leads(-21, 21), circle(0, -8, 13), circle(0, 8, 13)],
    '230/24 V',
  ),
  machine('motor_3p', 'Motor 3-fas', 'M', 'M', '3~', ['U', 'V', 'W']),
  machine('motor_1p', 'Motor 1-fas', 'M', 'M', '1~', ['L', 'N']),
  machine('generator', 'Generator', 'G', 'G', '~', ['L', 'N']),
  two(
    'solar_panel',
    'Solcellspanel (PV)',
    'power',
    'G',
    [
      ...leads(-14, 14),
      rect(-20, -14, 40, 28, 'white'),
      line(-20, 14, 20, -14),
      ...arrow(-34, -30, -22, -18),
      ...arrow(-26, -34, -14, -22),
    ],
    '400 Wp',
    [term('+', 0, -40), term('−', 0, 40)],
  ),
  converter('inverter', 'Växelriktare', '=', '~', ['DC', 'AC']),
  converter('rectifier', 'Likriktare / nätaggregat', '~', '=', ['AC', 'DC']),
  converter('vfd', 'Frekvensomriktare', '~', '~', ['in', 'ut']),
  two(
    'battery',
    'Batteri',
    'power',
    'G',
    [...leads(-4, 4), line(-14, -4, 14, -4), line(-7, 4, 7, 4), text(14, -12, '+', 10, { bold: true })],
    undefined,
    [term('+', 0, -40), term('−', 0, 40)],
  ),
  two('lamp', 'Lampa (schema)', 'power', 'E', [...leads(-10, 10), circle(0, 0, 10, 'white'), ...cross(10)]),
  two('signal_lamp', 'Signallampa', 'power', 'P', [
    ...leads(-8, 8),
    circle(0, 0, 8, 'white'),
    ...cross(8),
    line(8, -8, 13, -13),
    line(10, -2, 16, -3),
  ]),
  two('buzzer', 'Summer', 'power', 'P', [...leads(-10, 0), line(-10, -10, 10, -10), arc(0, -10, 10, 0, 180)]),
  two('heating_element', 'Värmeelement (schema)', 'power', 'E', [
    ...leads(-20, 20),
    rect(-8, -20, 16, 40, 'white'),
    line(-4, -12, 4, -8, -4, -4, 4, 0, -4, 4, 4, 8, -4, 12),
  ]),
];

// ---------------------------------------------------------------- Komponenter

const components: SymbolDef[] = [
  two('resistor', 'Resistor', 'components', 'R', [...leads(-16, 16), rect(-6, -16, 12, 32, 'white')]),
  two('potentiometer', 'Potentiometer', 'components', 'R', [
    ...leads(-16, 16),
    rect(-6, -16, 12, 32, 'white'),
    ...arrow(-14, 14, 14, -14),
  ]),
  two('capacitor', 'Kondensator', 'components', 'C', [...leads(-4, 4), line(-12, -4, 12, -4), line(-12, 4, 12, 4)]),
  two('inductor', 'Induktans (spole)', 'components', 'L', [
    ...leads(-16, 16),
    ...[-12, -4, 4, 12].map((y) => arc(0, y, 4, -90, 90)),
  ]),
  two('diode', 'Diod', 'components', 'R', [...leads(-8, 8), poly('white', -10, -8, 10, -8, 0, 8), line(-10, 8, 10, 8)]),
  two('led', 'Lysdiod (LED)', 'components', 'E', [
    ...leads(-8, 8),
    poly('white', -10, -8, 10, -8, 0, 8),
    line(-10, 8, 10, 8),
    ...arrow(8, -2, 16, -10),
    ...arrow(10, 4, 18, -4),
  ]),
  two('varistor', 'Varistor', 'components', 'R', [...leads(-16, 16), rect(-6, -16, 12, 32, 'white'), line(-10, 12, 10, -12, 14, -12)]),
];

// ---------------------------------------------------------------- Utökning

const p2 = poles(2);

/** Samlingsskena med fem anslutningar längs skenan. */
const busbar = (type: string, name: string, label: string): SymbolDef =>
  sym({
    type,
    name,
    category: 'central',
    prefix: 'W',
    primitives: [rect(-40, -3, 80, 6, 'solid'), text(-54, 0, label, 9, { bold: true })],
    terminals: [-40, -20, 0, 20, 40].map((x, i) => term(String(i + 1), x, 0)),
  });

central.push(
  sym({
    type: 'mcb_2p',
    name: 'Dvärgbrytare 2-pol',
    category: 'central',
    prefix: 'F',
    primitives: [...p2.xs.flatMap(mcbPole), dashed(-7, 2, p2.last - 7, 2)],
    terminals: p2.terminals,
    description: 'C16',
  }),
  sym({
    type: 'fuse_3p',
    name: 'Säkring 3-pol',
    category: 'central',
    prefix: 'F',
    primitives: p3.xs.flatMap((x) => [line(x, -40, x, 40), rect(x - 8, -20, 16, 40, 'white'), line(x, -20, x, 20)]),
    terminals: p3.terminals,
    description: 'D02 16 A',
  }),
  sym({
    type: 'disconnector_3p',
    name: 'Frånskiljare 3-pol',
    category: 'central',
    prefix: 'Q',
    primitives: [
      ...p3.xs.flatMap((x) => [...plainPole(x), line(x - 4, -16, x + 4, -16)]),
      dashed(-6, 3, p3.last - 6, 3),
    ],
    terminals: p3.terminals,
  }),
  sym({
    type: 'rcd_2p',
    name: 'Jordfelsbrytare 2-pol',
    category: 'central',
    prefix: 'F',
    primitives: [...p2.xs.flatMap(plainPole), ...rcdBox(-6, p2.last + 18)],
    terminals: p2.terminals,
    description: '40 A 30 mA typ A',
  }),
  sym({
    type: 'spd_3p',
    name: 'Överspänningsskydd 3-fas',
    category: 'central',
    prefix: 'F',
    primitives: p3.xs.flatMap((x) => [
      ...leads(-20, 20, x),
      rect(x - 8, -20, 16, 40, 'white'),
      line(x - 12, 14, x + 12, -14, x + 16, -14),
    ]),
    terminals: p3.terminals,
    description: 'Typ 1+2',
  }),
  busbar('busbar', 'Samlingsskena (fas)', 'L'),
  busbar('busbar_n', 'Nollskena (N)', 'N'),
  busbar('busbar_pe', 'Jordskena (PE)', 'PE'),
);

power.push(
  sym({
    type: 'kwh_meter_3p',
    name: 'Elmätare 3-fas',
    category: 'power',
    prefix: 'P',
    // 4-ledare: L1 L2 L3 N in (1,3,5,7) upptill, ut (2,4,6,8) nedtill.
    primitives: [
      ...p4.xs.flatMap((x) => leads(-20, 20, x)),
      rect(-12, -20, 144, 40, 'white'),
      line(-12, -8, 132, -8),
      text(60, 6, 'kWh 3~', 10, { bold: true }),
      text(0, -14, 'L1', 6),
      text(40, -14, 'L2', 6),
      text(80, -14, 'L3', 6),
      text(120, -14, 'N', 6),
    ],
    terminals: p4.terminals,
    description: '3×63 A',
  }),
  meter('wattmeter', 'Effektmätare', 'W'),
  meter('frequency_meter', 'Frekvensmätare', 'Hz'),
  machine('generator_3p', 'Generator 3-fas', 'G', 'G', '3~', ['U', 'V', 'W']),
  two('ev_charger_schema', 'Laddbox (schema)', 'power', 'E', [
    ...leads(-20, 20),
    rect(-20, -20, 40, 40, 'white'),
    text(0, 0, 'EV', 11, { bold: true, dy: -4 }),
    text(0, 0, 'Typ 2', 6, { dy: 9 }),
  ]),
  two('ups', 'UPS (avbrottsfri kraft)', 'power', 'G', [
    ...leads(-20, 20),
    rect(-20, -20, 40, 40, 'white'),
    text(0, 0, 'UPS', 10, { bold: true }),
  ]),
  two('energy_storage', 'Energilager (batteri)', 'power', 'G', [
    ...leads(-20, 20),
    rect(-20, -20, 40, 40, 'white'),
    line(-12, -4, 12, -4),
    line(-6, 4, 6, 4),
    line(0, -20, 0, -4),
    line(0, 4, 0, 20),
  ]),
);

components.push(
  two('zener', 'Zenerdiod', 'components', 'R', [
    ...leads(-8, 8),
    poly('white', -10, -8, 10, -8, 0, 8),
    line(-14, 4, -10, 8, 10, 8, 14, 12),
  ]),
  two('ntc', 'Termistor (NTC)', 'components', 'R', [
    ...leads(-16, 16),
    rect(-6, -16, 12, 32, 'white'),
    line(-12, 14, 12, -14, 16, -14),
    text(16, 6, 't°', 7, { bold: true }),
  ]),
  two('ldr', 'Fotoresistor (LDR)', 'components', 'R', [
    ...leads(-16, 16),
    rect(-6, -16, 12, 32, 'white'),
    ...arrow(-22, -14, -9, -4),
    ...arrow(-22, -4, -9, 6),
  ]),
  sym({
    type: 'transistor_npn',
    name: 'Transistor (NPN)',
    category: 'components',
    prefix: 'K',
    primitives: [
      circle(0, 0, 14, 'white'),
      line(-20, 0, -6, 0),
      line(-6, -8, -6, 8),
      line(-6, -4, 0, -10, 0, -40),
      line(-6, 4, 0, 10, 0, 40),
      arrowHead(-1, 9, 45, 4, 2.5),
    ],
    terminals: [term('C', 0, -40), term('B', -20, 0), term('E', 0, 40)],
  }),
  sym({
    type: 'junction_dot',
    name: 'Förgreningspunkt',
    category: 'components',
    prefix: 'X',
    primitives: [circle(0, 0, 3, 'solid')],
    terminals: [term('p', 0, 0)],
  }),
);

export const SCHEMA_SYMBOLS: SymbolDef[] = [...central, ...power, ...components];
