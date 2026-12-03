/**
 * Hur varje symboltyp beter sig elektriskt i simuleringen (logisk nivå:
 * spänningssatt/inte, inga strömmar eller impedanser).
 *
 *  - pairs   ledande vägar när apparaten är "påverkad" (till, dragen, intryckt)
 *  - nc      ledande vägar när apparaten INTE är påverkad (brytande kontakter)
 *  - always  ledande vägar oavsett läge (säkring som inte löst, mätare, motstånd …)
 *  - coil    spole (A1–A2) som påverkar apparatens egna och samnamnda kontakter
 *  - load    last som "går" när ena sidan är fas och andra nolla
 *  - source  spänningskälla (fas- resp. återledare)
 */
export type SimKind =
  | 'conductor'
  | 'protect'
  | 'breaker'
  | 'switch'
  | 'contact'
  | 'coil'
  | 'load'
  | 'motor3'
  | 'source'
  | 'module'
  | 'busbar';

export type ModuleLogic = 'time' | 'astro' | 'toggle' | 'impulse' | 'stair' | 'always';

export type LoadLook = 'light' | 'heat' | 'sound' | 'motor' | 'meter' | 'device';

export interface Behavior {
  kind: SimKind;
  pairs?: [string, string][];
  nc?: [string, string][];
  always?: [string, string][];
  coil?: [string, string];
  load?: [string, string];
  look?: LoadLook;
  /** Motor 3-fas: alla tre anslutningar. */
  phases?: string[];
  source?: { hot: string[]; ret: string[]; phase: string };
  /** Manövreras med klick: växla, eller hålls intryckt. */
  manual?: 'toggle' | 'momentary';
  /** Utgångsläge för manuella apparater (brytare i centralen står på TILL). */
  defaultOn?: boolean;
  /** Kan lösa ut vid kortslutning. */
  trips?: boolean;
  /** Tidrelä: fördröjning vid till- respektive frånslag. */
  delay?: 'on' | 'off';
  module?: ModuleLogic;
  /** Modulens utgångar (kopplas till L när modulen slår till). */
  outputs?: string[];
}

const poles = (n: number): [string, string][] =>
  Array.from({ length: n }, (_, i) => [String(2 * i + 1), String(2 * i + 2)] as [string, string]);

const P1 = poles(1);

const conductor = (always: [string, string][] = P1): Behavior => ({ kind: 'conductor', always });
const protect = (n: number): Behavior => ({ kind: 'protect', always: poles(n), trips: true });
const breaker = (n: number, trips = true): Behavior => ({
  kind: 'breaker',
  pairs: poles(n),
  manual: 'toggle',
  defaultOn: true,
  trips,
});
const load = (look: LoadLook, t: [string, string] = ['1', '2']): Behavior => ({ kind: 'load', load: t, look });
const contactor = (n: number): Behavior => ({ kind: 'coil', coil: ['A1', 'A2'], pairs: poles(n) });
const no = (manual: 'toggle' | 'momentary'): Behavior => ({ kind: 'switch', pairs: [['13', '14']], manual });
const nc = (manual: 'toggle' | 'momentary'): Behavior => ({ kind: 'switch', nc: [['11', '12']], manual });
const mod = (module: ModuleLogic, outputs = ['ut']): Behavior => ({ kind: 'module', module, outputs });

const TABLE: Record<string, Behavior> = {
  // Central & skydd
  fuse: protect(1),
  fuse_3p: protect(3),
  mcb: breaker(1),
  mcb_2p: breaker(2),
  mcb_3p: breaker(3),
  rcd: breaker(1, false),
  rcd_2p: breaker(2, false),
  rcd_4p: breaker(4, false),
  rcbo: breaker(1),
  main_switch_3p: breaker(3, false),
  disconnector_3p: breaker(3, false),
  motor_protector: breaker(3),
  terminal_block: conductor(),
  busbar: { kind: 'busbar' },
  busbar_n: { kind: 'busbar' },
  busbar_pe: { kind: 'busbar' },

  // Kraft, mätning & energi
  kwh_meter: conductor(),
  kwh_meter_3p: conductor(poles(4)),
  ammeter: conductor(),
  wattmeter: conductor(),
  current_transformer: conductor([['P1', 'P2']]),
  transformer: conductor(),
  vfd: conductor([['in', 'ut']]),
  inverter: conductor([['DC', 'AC']]),
  rectifier: conductor([['AC', 'DC']]),
  voltmeter: load('meter'),
  frequency_meter: load('meter'),
  lamp: load('light'),
  signal_lamp: load('light'),
  buzzer: load('sound'),
  heating_element: load('heat'),
  ev_charger_schema: load('device'),
  motor_1p: load('motor', ['L', 'N']),
  motor_3p: { kind: 'motor3', phases: ['U', 'V', 'W'], look: 'motor' },
  battery: { kind: 'source', source: { hot: ['+'], ret: ['−'], phase: 'DC' } },
  solar_panel: { kind: 'source', source: { hot: ['+'], ret: ['−'], phase: 'DC' } },
  generator: { kind: 'source', source: { hot: ['L'], ret: ['N'], phase: 'L1' } },
  ups: { kind: 'source', source: { hot: ['1'], ret: ['2'], phase: 'L1' } },
  energy_storage: { kind: 'source', source: { hot: ['1'], ret: ['2'], phase: 'DC' } },
  generator_3p: { kind: 'source', source: { hot: ['U', 'V', 'W'], ret: [], phase: '3' } },

  // Komponenter
  resistor: conductor(),
  potentiometer: conductor(),
  inductor: conductor(),
  diode: conductor(),
  zener: conductor(),
  ntc: conductor(),
  ldr: conductor(),
  led: load('light'),

  // Styr & automation
  contactor_1p: contactor(1),
  contactor_2p: contactor(2),
  contactor_3p: contactor(3),
  contactor_4p: contactor(4),
  relay: { kind: 'coil', coil: ['A1', 'A2'], pairs: [['11', '14']], nc: [['11', '12']] },
  timer_relay: { kind: 'coil', coil: ['A1', 'A2'], pairs: [['15', '18']], delay: 'on' },
  timer_relay_off: { kind: 'coil', coil: ['A1', 'A2'], pairs: [['15', '18']], delay: 'off' },
  coil: { kind: 'coil', coil: ['A1', 'A2'] },
  contact_no: { kind: 'contact', pairs: [['13', '14']], manual: 'toggle' },
  contact_nc: { kind: 'contact', nc: [['11', '12']], manual: 'toggle' },
  contact_co: { kind: 'contact', pairs: [['11', '14']], nc: [['11', '12']], manual: 'toggle' },
  push_no: no('momentary'),
  push_nc: nc('momentary'),
  estop: nc('toggle'),
  selector: no('toggle'),
  limit_switch: no('toggle'),
  pressure_switch: no('toggle'),
  level_switch: no('toggle'),
  thermostat_contact: nc('toggle'),
  float_switch: nc('toggle'),
  time_switch: mod('time'),
  astro_clock: mod('astro'),
  daylight_relay: mod('astro'),
  plejd: mod('toggle', ['Lut']),
  stair_timer: mod('stair'),
  impulse_relay: mod('impulse'),
  dimmer_module: mod('toggle'),
  smart_relay: mod('toggle'),
  knx_actuator: mod('toggle'),
  din_thermostat: mod('toggle'),
  load_guard: mod('always', ['ut', 'ut2']),
  phase_monitor: mod('always'),
  voltage_relay: mod('always'),
  soft_starter: mod('always'),
};

export const behaviorOf = (type: string): Behavior | undefined => TABLE[type];
