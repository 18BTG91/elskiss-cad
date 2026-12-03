import type { Primitive } from '../model/types';
import { arc, circle, line, rect } from '../symbols/helpers';

/**
 * Förenklade skissformer: hur man ritar en symbol för hand.
 *
 * IEC-symbolerna innehåller detaljer (text, prickar, små bågar) som ingen
 * ritar med penna. En skissform beskriver i stället det man faktiskt ritar,
 * t.ex. "fyrkant med urtavla" = astrour. Formerna anges i symbolens egna
 * koordinater och används både som mallar för igenkänningen och i
 * skissguiden (SKISS → IEC). Flera varianter per symbol är tillåtna.
 */
export interface SketchDef {
  type: string;
  /** Kort beskrivning av vad man ritar. */
  hint: string;
  /** Första varianten visas i guiden. */
  variants: Primitive[][];
}

const leadsV = (top: number, bottom: number, x = 0) => [line(x, -40, x, top), line(x, bottom, x, 40)];
const box = rect(-30, -20, 60, 40);
const zigzag = (y0: number, y1: number, n = 6, w = 7) =>
  line(0, y0, ...Array.from({ length: n }, (_, i) => [i % 2 ? -w : w, y0 + ((i + 0.5) * (y1 - y0)) / n]).flat(), 0, y1);
const slant = (x: number) => line(x, 40, x, 16, x - 12, -14);
const coilBox = (x: number) => rect(x - 10, -12, 20, 24);

export const SKETCHES: SketchDef[] = [
  {
    type: 'astro_clock',
    hint: 'Fyrkant med sol inuti (cirkel + strålar)',
    variants: [
      [box, circle(0, -2, 8), line(0, -14, 0, -18), line(10, -2, 16, -2), line(-10, -2, -16, -2), line(7, -10, 11, -14), line(-7, -10, -11, -14)],
    ],
  },
  {
    type: 'time_switch',
    hint: 'Fyrkant med urtavla och visare',
    variants: [
      [box, circle(0, 0, 12), line(0, 0, 0, -8), line(0, 0, 6, 0)],
      [box, circle(0, 0, 12)],
    ],
  },
  {
    type: 'plejd',
    hint: 'Fyrkant med radiovåg (två bågar) inuti',
    variants: [
      [box, arc(0, 10, 16, 220, 320), arc(0, 10, 8, 220, 320)],
      [circle(0, 4, 10), arc(0, 4, 18, 220, 320)],
    ],
  },
  {
    type: 'kwh_meter',
    hint: 'Fyrkant med vågrätt streck upptill',
    variants: [
      [...leadsV(-20, 20), rect(-20, -20, 40, 40), line(-20, -8, 20, -8)],
      [rect(-20, -20, 40, 40), line(-20, -8, 20, -8)],
    ],
  },
  {
    type: 'kwh_meter_3p',
    hint: 'Bred rektangel med vågrätt streck upptill (L1 L2 L3 N)',
    variants: [
      [...[0, 40, 80, 120].flatMap((x) => leadsV(-20, 20, x)), rect(-12, -20, 144, 40), line(-12, -8, 132, -8)],
      [rect(-12, -20, 144, 40), line(-12, -8, 132, -8)],
    ],
  },
  {
    type: 'relay',
    hint: 'Liten fyrkant (spole) + ett snett kontaktstreck bredvid',
    variants: [[coilBox(-60), line(0, 40, 0, 16, -10, -18), line(-20, -40, -20, -18)], [coilBox(-60), slant(0)]],
  },
  {
    type: 'coil',
    hint: 'Liten fyrkant med ledare upp och ned (A1/A2)',
    variants: [[line(0, -40, 0, -12), coilBox(0), line(0, 12, 0, 40)], [coilBox(0)]],
  },
  {
    type: 'contactor_3p',
    hint: 'Liten fyrkant + tre sneda brytarstreck i rad',
    variants: [[coilBox(-60), slant(0), slant(40), slant(80)], [slant(0), slant(40), slant(80)]],
  },
  {
    type: 'fuse',
    hint: 'Rektangel med en linje rakt igenom',
    variants: [[line(0, -40, 0, 40), rect(-8, -20, 16, 40)]],
  },
  {
    type: 'mcb',
    hint: 'Linje med snett brytarstreck och ett litet kryss',
    variants: [[line(0, 40, 0, 16, -14, -12), line(0, -16, 0, -40), line(-4, -20, 4, -12), line(-4, -12, 4, -20)]],
  },
  {
    type: 'resistor',
    hint: 'Smal rektangel – eller sicksack – mellan två ledare',
    variants: [[...leadsV(-16, 16), rect(-6, -16, 12, 32)], [zigzag(-40, 40)], [line(0, -40, 0, -18), zigzag(-18, 18), line(0, 18, 0, 40)]],
  },
  {
    type: 'capacitor',
    hint: 'Två parallella streck mellan två ledare',
    variants: [[...leadsV(-4, 4), line(-12, -4, 12, -4), line(-12, 4, 12, 4)]],
  },
  {
    type: 'battery',
    hint: 'Ett långt och ett kort parallellt streck',
    variants: [[...leadsV(-4, 4), line(-14, -4, 14, -4), line(-7, 4, 7, 4)]],
  },
  {
    type: 'lamp',
    hint: 'Cirkel med kryss och ledare upp och ned',
    variants: [[...leadsV(-10, 10), circle(0, 0, 10), line(-7, -7, 7, 7), line(7, -7, -7, 7)]],
  },
  {
    type: 'earth',
    hint: 'Lodrätt streck med tre allt kortare vågräta streck',
    variants: [[line(0, -20, 0, 0), line(-12, 0, 12, 0), line(-7, 5, 7, 5), line(-2, 10, 2, 10)]],
  },
  {
    type: 'contact_no',
    hint: 'Linje med ett snett streck i mitten (öppen kontakt)',
    variants: [[line(0, 40, 0, 16, -12, -14), line(0, -16, 0, -40)]],
  },
  {
    type: 'contact_nc',
    hint: 'Linje med snett streck som når en hake (sluten kontakt)',
    variants: [[line(0, 40, 0, 16, 13, -19), line(0, -40, 0, -16, 12, -16)]],
  },
  {
    type: 'diode',
    hint: 'Triangel (pilspets) med tvärstreck framför',
    variants: [[...leadsV(-8, 8), line(-10, -8, 10, -8, 0, 8, -10, -8), line(-10, 8, 10, 8)]],
  },
  {
    type: 'inductor',
    hint: 'Tre–fyra bågar i rad (spole)',
    variants: [[...leadsV(-16, 16), ...[-12, -4, 4, 12].map((y) => arc(0, y, 4, -90, 90))]],
  },
  {
    type: 'transformer',
    hint: 'Två cirklar som överlappar',
    variants: [[...leadsV(-21, 21), circle(0, -8, 13), circle(0, 8, 13)], [circle(0, -8, 13), circle(0, 8, 13)]],
  },
  {
    type: 'motor_3p',
    hint: 'Cirkel med ett M i',
    variants: [[circle(0, 0, 16), line(-8, 7, -8, -7, 0, 3, 8, -7, 8, 7)]],
  },
  {
    type: 'light',
    hint: 'Cirkel med kryss (X) – armatur i planritning',
    variants: [[circle(0, 0, 10), line(-7, -7, 7, 7), line(7, -7, -7, 7)]],
  },
  {
    type: 'socket',
    hint: 'Halvcirkel med streck under och stam nedåt',
    variants: [[arc(0, 0, 12, 180, 360), line(-12, 0, 12, 0), line(0, 0, 0, 20), line(-12, -16, 12, -16)], [arc(0, 0, 12, 180, 360), line(-12, 0, 12, 0), line(0, 0, 0, 20)]],
  },
  {
    type: 'switch_1p',
    hint: 'Liten cirkel med snett streck och hake',
    variants: [[circle(0, 0, 6), line(4, -4, 16, -16), line(16, -16, 21, -11)], [circle(0, 0, 6), line(4, -4, 16, -16)]],
  },
  {
    type: 'switch_2way',
    hint: 'Liten cirkel med sneda streck åt två håll',
    variants: [[circle(0, 0, 6), line(4, -4, 16, -16), line(16, -16, 21, -11), line(-4, 4, -16, 16), line(-16, 16, -21, 11)]],
  },
  {
    type: 'junction_box',
    hint: 'Liten cirkel',
    variants: [[circle(0, 0, 7)]],
  },
  {
    type: 'push_button',
    hint: 'Cirkel i cirkel',
    variants: [[circle(0, 0, 7), circle(0, 0, 3)]],
  },
  {
    type: 'fluorescent',
    hint: 'Långt streck med korta tvärstreck i ändarna',
    variants: [[line(-30, 0, 30, 0), line(-30, -6, -30, 6), line(30, -6, 30, 6)]],
  },
];

export const SKETCH_BY_TYPE: Record<string, SketchDef> = Object.fromEntries(SKETCHES.map((s) => [s.type, s]));
