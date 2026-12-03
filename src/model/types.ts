/**
 * ElSkiss CAD – kärndatamodell.
 *
 * Allt som sparas i projektfilen (JSON) definieras här. Modellen är ren data
 * (inga klasser, inga funktioner) så att den kan serialiseras, versioneras,
 * diffas för ångra/gör om och i framtiden synkas mellan klienter.
 *
 * Koordinatsystem: "världsenheter" med y-axeln nedåt (som canvas/SVG).
 * 1 rutnätssteg = project.gridSize världsenheter.
 */

export type Vec2 = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

// ---------------------------------------------------------------- Lager

export type LayerId = 'background' | 'wiring' | 'symbols' | 'text';

export interface Layer {
  id: LayerId;
  name: string;
  visible: boolean;
  locked: boolean;
}

// ---------------------------------------------------------------- Symboler

/**
 * Geometriska primitiver som ett symbolutseende byggs av. Samma lista ritas
 * både på canvas (Konva) och exporteras till SVG/PDF – en enda sanning.
 * Vinklar i grader, medurs från +x (y nedåt).
 */
export type Fill = 'white' | 'solid';

export type Primitive =
  | { kind: 'line'; points: number[]; closed?: boolean; fill?: Fill; dash?: number[] }
  | { kind: 'circle'; x: number; y: number; r: number; fill?: Fill }
  | { kind: 'arc'; x: number; y: number; r: number; start: number; end: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; fill?: Fill }
  /**
   * Text centrerad på (x,y). Hålls alltid läsbar: roteras/speglas inte med symbolen.
   * `dy` förskjuter i läsriktningen (skärmens y), så flera rader förblir staplade
   * även när symbolen roteras.
   */
  | { kind: 'text'; x: number; y: number; text: string; size: number; bold?: boolean; dy?: number };

/** Anslutningspunkt i symbolens lokala koordinater (ligger alltid på rutnätet). */
export interface TerminalDef {
  id: string;
  x: number;
  y: number;
}

export type SymbolCategory =
  | 'outlets'
  | 'switches'
  | 'lighting'
  | 'equipment'
  | 'comms'
  | 'central'
  | 'power'
  | 'control'
  | 'components';

/** Definition i symbolbiblioteket (statisk, sparas INTE i projektfilen). */
export interface SymbolDef {
  type: string;
  name: string;
  category: SymbolCategory;
  /** Referensbeteckningsprefix enligt IEC 81346, t.ex. "S", "E", "F", "X". */
  prefix: string;
  primitives: Primitive[];
  terminals: TerminalDef[];
  /** Lokal omslutande rektangel, används för träffyta, markering och export. */
  bounds: Rect;
  defaultProps?: Partial<ComponentProps>;
}

// ---------------------------------------------------------------- Instanser

export type Rotation = 0 | 90 | 180 | 270;

export interface ComponentProps {
  /** Referensbeteckning, t.ex. "Q1", "S1". */
  designation: string;
  description: string;
  /** Grupptillhörighet i centralen, t.ex. "3". */
  group: string;
  /** Kabeltyp, t.ex. "EKK 3G1,5". */
  cable: string;
}

/** En utplacerad symbol på ritningen. Pekar på biblioteket via `type`. */
export interface ComponentInstance {
  id: string;
  type: string;
  x: number;
  y: number;
  rotation: Rotation;
  mirrored: boolean;
  props: ComponentProps;
}

// ---------------------------------------------------------------- Ledningar

/** L = fas, N = nolla, PE = skyddsjord, SW = tändtråd (switchad fas). */
export type ConductorKind = 'L' | 'N' | 'PE' | 'SW';

export interface TerminalRef {
  componentId: string;
  terminalId: string;
}

/**
 * En ledare som polyline med enbart horisontella/vertikala segment.
 * `points` är platt [x0, y0, x1, y1, ...] (samma format som Konva).
 * `from`/`to` är null om änden är fri, annars kopplad till en anslutningspunkt –
 * då följer änden med när symbolen flyttas/roteras.
 */
export interface Wire {
  id: string;
  points: number[];
  from: TerminalRef | null;
  to: TerminalRef | null;
  conductor: ConductorKind;
  label: string;
  cable: string;
}

// ---------------------------------------------------------------- Projekt

export interface BackgroundImage {
  dataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  opacity: number;
}

export interface Project {
  format: 'elskiss-cad';
  version: 1;
  name: string;
  gridSize: number;
  layers: Layer[];
  components: ComponentInstance[];
  wires: Wire[];
  background: BackgroundImage | null;
}
