export type DiceFinish = 'glossy' | 'matte' | 'metallic' | 'marble' | 'pearl' | 'crystal';
export type DiceFaceStyle = 'auto' | 'pips' | 'numbers';

export interface DiceRollEvent {
  value: number;
  sides: number;
}

export interface Dice3DOptions {
  /** Number of sides (2..100). Authentic polyhedra for 2, 4, 6, 8, 10, 12, 20. */
  sides?: number;
  /** Hex body color, e.g. "#b83227". */
  color?: string;
  /** Hex numeral / pip inlay color, e.g. "#f7f1e3". */
  textColor?: string;
  /** Surface material finish preset. */
  finish?: DiceFinish;
  /** Display classic pips or numerals on D6. */
  faceStyle?: DiceFaceStyle;
  /** Play synthesized Web Audio roll clacks. */
  sound?: boolean;
  /** Render grounded soft contact shadow below die. */
  shadow?: boolean;
  /** Gently orbit when idle. */
  autoRotate?: boolean;
  /** Spin animation duration in milliseconds. */
  spinDuration?: number;
  /** Disable pointer click/drag interaction. */
  disabled?: boolean;
  /** Initial visible face value. */
  initialValue?: number | null;
  onRollStart?: (event: { sides: number }) => void;
  onRollComplete?: (event: DiceRollEvent) => void;
  onChange?: (state: Dice3DOptions & { value: number }) => void;
}

export declare const FINISH_MAP: Record<DiceFinish, number>;

export declare class Dice3D {
  constructor(container: HTMLElement | string, options?: Dice3DOptions);
  roll(targetValue?: number | null, customSpinAxis?: [number, number] | null): Promise<number>;
  setOptions(partial: Partial<Dice3DOptions>): void;
  getValue(): number;
  getOptions(): Dice3DOptions;
  resize(): void;
  destroy(): void;
}

export declare function registerDiceElement(tagName?: string): void;

export default Dice3D;
