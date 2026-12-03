import type { Primitive, SymbolDef } from '../model/types';
import {
  arc,
  arrow,
  arrowHead,
  circle,
  cross,
  dashed,
  halfDisc,
  labeledBox,
  labeledCircle,
  line,
  poly,
  rect,
  sun,
  switchArm,
  sym,
  term,
  text,
} from './helpers';

/**
 * Plansymboler för installationsritningar (förenklade efter IEC 60617 / SS 4210).
 * Plansymboler ansluts antingen i centrum ("p" i 0,0 – ledningen göms under
 * den vita fyllningen) eller i änden av en kort stam ("p" i 0,20).
 */

const CENTER = [term('p', 0, 0)];
const STALK = [term('p', 0, 20)];

// ---------------------------------------------------------------- Uttag & anslutning

function socket(type: string, name: string, extra: Primitive[] = [], pe = true, description?: string): SymbolDef {
  return sym({
    type,
    name,
    category: 'outlets',
    prefix: 'X',
    primitives: [
      arc(0, 0, 12, 180, 360),
      line(-12, 0, 12, 0),
      line(0, 0, 0, 20),
      ...(pe ? [line(-12, -16, 12, -16)] : []),
      ...extra,
    ],
    terminals: STALK,
    description,
  });
}

/** Tele-/datauttag: triangel med bokstav. */
function commOutlet(type: string, name: string, label: string): SymbolDef {
  return sym({
    type,
    name,
    category: 'comms',
    prefix: 'X',
    primitives: [line(0, 8, 0, 20), poly('white', -12, 8, 0, -14, 12, 8), text(0, 1, label, 7, { bold: true })],
    terminals: STALK,
  });
}

const outlets: SymbolDef[] = [
  socket('socket', 'Vägguttag (jordat)'),
  socket('socket_unearthed', 'Vägguttag (ojordat)', [], false),
  socket('socket_double', 'Dubbeluttag (jordat)', [text(20, -8, '2', 10, { bold: true })]),
  socket('socket_triple', 'Trippeluttag (jordat)', [text(20, -8, '3', 10, { bold: true })]),
  socket('socket_ip44', 'Uttag IP44 (våtrum/ute)', [text(28, -8, 'IP44', 7, { bold: true })]),
  socket('socket_switched', 'Uttag med brytare', [line(8, -9, 18, -19), line(18, -19, 23, -14)]),
  socket('socket_usb', 'Uttag med USB', [text(24, -8, 'USB', 7, { bold: true })]),
  socket(
    'socket_cee',
    'CEE-uttag 3-fas',
    [line(-4, 10, 4, 6), line(-4, 14, 4, 10), line(-4, 18, 4, 14)],
    true,
    '16 A 5-pol',
  ),
  sym({
    type: 'connection_fixed',
    name: 'Fast anslutning',
    category: 'outlets',
    prefix: 'X',
    primitives: [line(0, 6, 0, 20), rect(-6, -6, 12, 12, 'white'), line(-6, 6, 6, -6)],
    terminals: STALK,
  }),
  sym({
    type: 'stove_outlet',
    name: 'Spisanslutning',
    category: 'outlets',
    prefix: 'X',
    primitives: [line(0, 8, 0, 20), rect(-16, -12, 32, 20, 'white'), text(0, -2, 'SPIS', 8, { bold: true })],
    terminals: STALK,
    description: '3-fas 16 A',
  }),
  sym({
    type: 'junction_box',
    name: 'Kopplingsdosa',
    category: 'outlets',
    prefix: 'X',
    primitives: [circle(0, 0, 7, 'white'), circle(0, 0, 2, 'solid')],
    terminals: CENTER,
  }),
];

// ---------------------------------------------------------------- Brytare & manöver

const knob = circle(0, 0, 6, 'white');

function planSwitch(type: string, name: string, primitives: Primitive[], prefix = 'S'): SymbolDef {
  return sym({ type, name, category: 'switches', prefix, primitives, terminals: CENTER });
}

const switches: SymbolDef[] = [
  planSwitch('switch_1p', 'Strömbrytare 1-pol', [knob, ...switchArm(-45, 1)]),
  planSwitch('switch_2p', 'Strömbrytare 2-pol', [knob, ...switchArm(-45, 2)]),
  planSwitch('switch_3p', 'Strömbrytare 3-pol', [knob, ...switchArm(-45, 3)]),
  planSwitch('switch_series', 'Kronströmbrytare', [knob, ...switchArm(-30, 1), ...switchArm(-72, 1)]),
  planSwitch('switch_2way', 'Trappströmbrytare', [knob, ...switchArm(-45, 1), ...switchArm(135, 1)]),
  planSwitch('switch_intermediate', 'Korsbrytare (mellan)', [
    ...switchArm(-45, 1),
    ...switchArm(135, 1),
    line(-14, -14, 14, 14),
    knob,
  ]),
  planSwitch('dimmer', 'Dimmer', [knob, ...switchArm(-45, 1), ...arrow(2, -16, 16, -2)]),
  planSwitch('switch_timer', 'Tidströmbrytare', [knob, ...switchArm(-45, 1), text(16, 6, 't', 9, { bold: true })]),
  planSwitch('switch_blind', 'Persiennbrytare', [knob, ...arrow(12, 4, 12, -14), ...arrow(20, -14, 20, 4)]),
  planSwitch('push_button', 'Tryckknapp', [circle(0, 0, 7, 'white'), circle(0, 0, 3)]),
  planSwitch('push_button_lit', 'Tryckknapp m. indikering', [
    circle(0, 0, 7, 'white'),
    circle(0, 0, 3),
    line(6, -6, 10, -10),
    line(8, -2, 13, -3),
    line(2, -8, 3, -13),
  ]),
  planSwitch('thermostat', 'Rumstermostat', [circle(0, 0, 10, 'white'), text(0, 0, 't°', 9, { bold: true })], 'B'),
  planSwitch('motion_sensor', 'Rörelsevakt (PIR)', [circle(0, 0, 11, 'white'), text(0, 0, 'PIR', 8, { bold: true })], 'B'),
  planSwitch(
    'presence_sensor',
    'Närvarodetektor (tak)',
    [circle(0, 0, 11, 'white'), arc(0, 0, 7, 200, 340), text(0, 3, 'N', 7, { bold: true })],
    'B',
  ),
];

// ---------------------------------------------------------------- Belysning

function luminaire(type: string, name: string, primitives: Primitive[], terminals = CENTER): SymbolDef {
  return sym({ type, name, category: 'lighting', prefix: 'E', primitives, terminals });
}

const lighting: SymbolDef[] = [
  luminaire('light', 'Belysningspunkt', [circle(0, 0, 10, 'white'), ...cross(10)]),
  luminaire('light_wall', 'Vägglampa', [line(0, 10, 0, 20), circle(0, 0, 10, 'white'), ...cross(10)], STALK),
  luminaire('spotlight', 'Spotlight', [
    circle(0, 0, 8, 'white'),
    ...cross(8),
    line(-6, 11, -9, 17),
    line(0, 12, 0, 19),
    line(6, 11, 9, 17),
  ]),
  luminaire('downlight', 'Downlight (infälld)', [rect(-9, -9, 18, 18, 'white'), circle(0, 0, 5), ...cross(5)]),
  luminaire('fluorescent', 'Lysrörs-/LED-armatur', [line(-30, 0, 30, 0), line(-30, -6, -30, 6), line(30, -6, 30, 6)]),
  luminaire('led_strip', 'LED-list', [dashed(-40, 0, 40, 0), line(-40, -5, -40, 5), line(40, -5, 40, 5)]),
  luminaire('emergency_light', 'Nödbelysning', [circle(0, 0, 13, 'white'), circle(0, 0, 10), ...cross(10)]),
  luminaire('exit_sign', 'Utrymningsskylt', [rect(-18, -10, 36, 20, 'white'), ...arrow(10, 0, -10, 0)]),
  luminaire('floodlight', 'Strålkastare (ute)', [
    circle(0, 0, 8, 'white'),
    ...cross(8),
    line(9, -4, 18, -10),
    line(10, 0, 20, 0),
    line(9, 4, 18, 10),
  ]),
];

// ---------------------------------------------------------------- Apparater & värme

function device(type: string, name: string, prefix: string, primitives: Primitive[], description?: string): SymbolDef {
  return sym({ type, name, category: 'equipment', prefix, primitives, terminals: STALK, description });
}

const equipment: SymbolDef[] = [
  device('heater', 'Elradiator', 'E', [
    line(0, 8, 0, 20),
    rect(-20, -8, 40, 16, 'white'),
    line(-10, -8, -10, 8),
    line(0, -8, 0, 8),
    line(10, -8, 10, 8),
  ]),
  device('floor_heating', 'Golvvärme', 'E', [
    line(0, 12, 0, 20),
    rect(-20, -12, 40, 24, 'white'),
    line(-14, 6, -14, -6, -7, -6, -7, 6, 0, 6, 0, -6, 7, -6, 7, 6, 14, 6, 14, -6),
  ]),
  device('towel_dryer', 'Handdukstork', 'E', [
    line(0, 12, 0, 20),
    rect(-12, -14, 24, 26, 'white'),
    line(-12, -6, 12, -6),
    line(-12, 0, 12, 0),
    line(-12, 6, 12, 6),
  ]),
  device('water_heater', 'Varmvattenberedare', 'E', [line(0, 12, 0, 20), circle(0, 0, 12, 'white'), text(0, 0, 'VVB', 7, { bold: true })]),
  device('heat_pump', 'Värmepump', 'E', [line(0, 12, 0, 20), rect(-16, -12, 32, 24, 'white'), text(0, 0, 'VP', 9, { bold: true })]),
  device('motor_plan', 'Motor', 'M', [line(0, 12, 0, 20), circle(0, 0, 12, 'white'), text(0, 0, 'M', 12, { bold: true })]),
  device('fan', 'Fläkt / frånluft', 'M', [
    line(0, 12, 0, 20),
    circle(0, 0, 12, 'white'),
    ...[-90, 30, 150].map((d) => line(0, 0, 9 * Math.cos((d * Math.PI) / 180), 9 * Math.sin((d * Math.PI) / 180))),
    circle(0, 0, 2, 'solid'),
  ]),
  device('ev_charger', 'Laddbox (elbil)', 'E', [line(0, 12, 0, 20), rect(-16, -14, 32, 26, 'white'), text(0, -1, 'EV', 10, { bold: true })], '11 kW, typ 2'),
  device('stove', 'Spis / häll', 'E', [
    line(0, 12, 0, 20),
    rect(-16, -14, 32, 26, 'white'),
    circle(-7, -6, 4),
    circle(7, -6, 4),
    circle(-7, 5, 4),
    circle(7, 5, 4),
  ]),
  device('washer', 'Tvättmaskin', 'E', [line(0, 12, 0, 20), rect(-14, -14, 28, 26, 'white'), circle(0, 0, 8), circle(0, 0, 3)]),
  device('dist_board', 'Elcentral (grupp)', 'A', [line(0, 12, 0, 20), rect(-20, -12, 40, 24, 'white'), poly('solid', -20, 12, 20, -12, 20, 12)]),
  device('meter_cabinet', 'Mätarskåp', 'P', [line(0, 12, 0, 20), rect(-20, -12, 40, 24, 'white'), text(0, 0, 'kWh', 8, { bold: true })]),
];

// ---------------------------------------------------------------- Tele, data & larm

const comms: SymbolDef[] = [
  commOutlet('data_outlet', 'Datauttag (RJ45)', 'D'),
  commOutlet('tv_outlet', 'Antennuttag (TV)', 'TV'),
  commOutlet('tel_outlet', 'Teleuttag', 'T'),
  commOutlet('fiber_outlet', 'Fiberuttag', 'F'),
  sym({
    type: 'wifi_ap',
    name: 'Trådlös accesspunkt',
    category: 'comms',
    prefix: 'K',
    primitives: [circle(0, 0, 11, 'white'), text(0, 0, 'AP', 8, { bold: true })],
    terminals: CENTER,
  }),
  sym({
    type: 'smoke_detector',
    name: 'Brandvarnare',
    category: 'comms',
    prefix: 'B',
    primitives: [circle(0, 0, 11, 'white'), text(0, 0, 'BV', 8, { bold: true })],
    terminals: CENTER,
  }),
  sym({
    type: 'doorbell',
    name: 'Ringklocka',
    category: 'comms',
    prefix: 'P',
    primitives: [
      line(0, 10, 0, 20),
      line(-5, 0, -5, 10, 5, 10, 5, 0),
      arc(0, 0, 10, 180, 360),
      line(-10, 0, 10, 0),
    ],
    terminals: STALK,
  }),
  sym({
    type: 'bell_button',
    name: 'Ringknapp',
    category: 'comms',
    prefix: 'S',
    primitives: [rect(-8, -8, 16, 16, 'white'), circle(0, 0, 3, 'solid')],
    terminals: CENTER,
  }),
  sym({
    type: 'speaker',
    name: 'Högtalare',
    category: 'comms',
    prefix: 'P',
    primitives: [rect(-8, -6, 6, 12, 'white'), poly('white', -2, -6, 8, -14, 8, 14, -2, 6)],
    terminals: CENTER,
  }),
  sym({
    type: 'camera',
    name: 'Kamera',
    category: 'comms',
    prefix: 'B',
    primitives: [rect(-12, -7, 18, 14, 'white'), poly('white', 6, -3, 14, -7, 14, 7, 6, 3)],
    terminals: CENTER,
  }),
  sym({
    type: 'siren',
    name: 'Larmsiren',
    category: 'comms',
    prefix: 'P',
    primitives: [circle(0, 0, 10, 'white'), poly('solid', -4, -6, 6, 0, -4, 6)],
    terminals: CENTER,
  }),
];

// ---------------------------------------------------------------- Utökning

const center = (type: string, name: string, category: SymbolDef['category'], prefix: string, primitives: Primitive[]) =>
  sym({ type, name, category, prefix, primitives, terminals: CENTER });

outlets.push(
  socket('socket_floor', 'Golvuttag', [rect(-17, -21, 34, 26)]),
  socket('socket_shaver', 'Rakuttag (badrum)', [circle(18, -9, 4), circle(18, -3, 4)]),
  socket('socket_timer', 'Uttag med timer', [circle(22, -8, 6), line(22, -8, 22, -12), line(22, -8, 25, -8)]),
  socket('socket_car', 'Motorvärmaruttag', [text(24, -8, 'BIL', 7, { bold: true })]),
  center('junction_box_ip', 'Kopplingsdosa IP65', 'outlets', 'X', [
    circle(0, 0, 7, 'white'),
    circle(0, 0, 2, 'solid'),
    text(20, -8, 'IP65', 7, { bold: true }),
  ]),
  center('ceiling_outlet', 'Takuttag (DCL)', 'outlets', 'X', [circle(0, 0, 8, 'white'), halfDisc(8)]),
  center('wall_box', 'Apparatdosa', 'outlets', 'X', [rect(-7, -7, 14, 14, 'white')]),
);

switches.push(
  planSwitch('switch_key', 'Nyckelbrytare', [
    knob,
    ...switchArm(-45, 1),
    circle(-15, 10, 3),
    line(-12, 10, -4, 10),
    line(-7, 10, -7, 13),
  ]),
  planSwitch('switch_pull', 'Dragströmbrytare', [knob, ...switchArm(-45, 1), line(16, -16, 16, -2), arrowHead(16, -2, 90)]),
  planSwitch('switch_ip44', 'Strömbrytare IP44', [knob, ...switchArm(-45, 1), text(-12, 12, 'IP44', 7, { bold: true })]),
  planSwitch('switch_lit', 'Strömbrytare m. indikering', [circle(0, 0, 6, 'white'), ...cross(6), ...switchArm(-45, 1)]),
  planSwitch('twilight_sensor', 'Skymningsgivare', [circle(0, 0, 11, 'white'), ...sun(0, 0)], 'B'),
  planSwitch('humidity_sensor', 'Fuktgivare', labeledCircle('RH'), 'B'),
  planSwitch('temp_sensor', 'Temperaturgivare', labeledCircle('T°'), 'B'),
);

const lamp = [circle(0, 0, 10, 'white'), ...cross(10)];
lighting.push(
  luminaire('light_switched', 'Armatur m. strömbrytare', [...lamp, line(7, -7, 16, -16), line(16, -16, 21, -11)]),
  luminaire('light_ip44', 'Armatur IP44 (våtrum)', [...lamp, text(24, -10, 'IP44', 7, { bold: true })]),
  luminaire('light_pir', 'Armatur m. rörelsevakt', [...lamp, text(22, -10, 'PIR', 7, { bold: true })]),
  luminaire('track_light', 'Ljusskena med spotar', [
    line(-40, 0, 40, 0),
    line(-40, -5, -40, 5),
    line(40, -5, 40, 5),
    circle(-24, 0, 5, 'white'),
    circle(0, 0, 5, 'white'),
    circle(24, 0, 5, 'white'),
  ]),
  luminaire('fluorescent_2', 'Armatur 2-rör', [line(-30, -3, 30, -3), line(-30, 3, 30, 3), line(-30, -7, -30, 7), line(30, -7, 30, 7)]),
  luminaire('ground_spot', 'Markspot', [rect(-10, -10, 20, 20, 'white'), circle(0, 0, 6), ...cross(6)]),
);

equipment.push(
  device('dishwasher', 'Diskmaskin', 'E', labeledBox('DM')),
  device('dryer', 'Torktumlare', 'E', labeledBox('TT')),
  device('oven', 'Inbyggnadsugn', 'E', [line(0, 12, 0, 20), rect(-16, -12, 32, 24, 'white'), rect(-11, -5, 22, 12)]),
  device('microwave', 'Mikrovågsugn', 'E', labeledBox('MV')),
  device('fridge', 'Kyl / frys', 'E', labeledBox('KF')),
  device('sauna', 'Bastuaggregat', 'E', labeledBox('BA'), '6,6 kW 3-fas'),
  device('ir_heater', 'Infravärmare', 'E', [
    line(0, 8, 0, 20),
    rect(-20, -8, 40, 16, 'white'),
    line(-16, 2, -12, -3, -8, 2, -4, -3, 0, 2, 4, -3, 8, 2, 12, -3, 16, 2),
  ]),
  device('cooker_hood', 'Köksfläkt', 'M', [line(0, 12, 0, 20), poly('white', -16, 12, 16, 12, 8, -10, -8, -10), text(0, 3, 'FL', 8, { bold: true })]),
  device('circ_pump', 'Cirkulationspump', 'M', [line(0, 12, 0, 20), circle(0, 0, 12, 'white'), poly(undefined, -8, 6, 8, 6, 0, -12)]),
  device('boiler', 'Elpanna', 'E', labeledBox('EP')),
);

comms.push(
  center('door_phone', 'Porttelefon', 'comms', 'P', [rect(-10, -12, 20, 24, 'white'), circle(0, -5, 3), rect(-5, 2, 10, 6)]),
  center('code_lock', 'Kodlås', 'comms', 'S', [
    rect(-9, -12, 18, 24, 'white'),
    ...[-4, 0, 4].flatMap((x) => [-6, 0, 6].map((y) => circle(x, y, 1.2, 'solid'))),
  ]),
  center('alarm_panel', 'Larmcentral', 'comms', 'A', [rect(-14, -10, 28, 20, 'white'), text(0, 0, 'LC', 8, { bold: true })]),
  center('door_contact', 'Magnetkontakt (dörr)', 'comms', 'B', [rect(-12, -5, 10, 10, 'white'), rect(2, -5, 10, 10, 'solid')]),
  center('glass_break', 'Glaskrossdetektor', 'comms', 'B', labeledCircle('GK')),
  center('heat_detector', 'Värmedetektor', 'comms', 'B', labeledCircle('VD')),
  center('water_leak', 'Vattenläckagevakt', 'comms', 'B', labeledCircle('VL')),
  center('network_switch', 'Nätverksswitch', 'comms', 'K', [rect(-16, -8, 32, 16, 'white'), text(0, 0, 'SW', 8, { bold: true })]),
  center('media_cabinet', 'Mediacentral / fiberskåp', 'comms', 'A', [rect(-16, -12, 32, 24, 'white'), text(0, 0, 'MC', 9, { bold: true })]),
);

export const PLAN_SYMBOLS: SymbolDef[] = [...outlets, ...switches, ...lighting, ...equipment, ...comms];
