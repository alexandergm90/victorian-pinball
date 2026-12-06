export type ComponentType =
  | 'ramp'
  | 'peg'
  | 'bumper'
  | 'spring'
  | 'pinwheel'
  | 'bell'
  | 'splitter'
  | 'lift'
  | 'flipper';

export const COMPONENT_TYPES: ComponentType[] = [
  'ramp',
  'peg',
  'bumper',
  'spring',
  'flipper',
  'pinwheel',
  'bell',
  'splitter',
  'lift',
];

/** A component installed in the machine. Rotation is in degrees, clockwise (y-down). */
export interface Placement {
  id: string;
  type: ComponentType;
  x: number;
  y: number;
  rot: number;
  mirror?: boolean;
  /** Flipper only: fire automatically when a marble falls onto it. */
  auto?: boolean;
}

export type Inventory = Record<ComponentType, number>;

export interface Upgrades {
  extraMarbles: number;
  springPower: number; // multiplier
  bumperScore: number; // multiplier
  pegScore: number; // multiplier (pegs + ramps)
  extraCharges: number;
  comboWindow: number; // seconds added
  bellDuration: number; // seconds added
}

export const DEFAULT_UPGRADES: Upgrades = {
  extraMarbles: 0,
  springPower: 1,
  bumperScore: 1,
  pegScore: 1,
  extraCharges: 0,
  comboWindow: 0,
  bellDuration: 0,
};

export interface Vec {
  x: number;
  y: number;
}
