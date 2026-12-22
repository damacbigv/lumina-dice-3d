import { Dice3D, FINISH_MAP } from './dice3d.js';
import { registerDiceElement } from './web-component.js';

// Auto-register `<dice-3d>` when loaded in a browser
if (typeof window !== 'undefined') {
  registerDiceElement('dice-3d');
}

export { Dice3D, FINISH_MAP, registerDiceElement };
export default Dice3D;
