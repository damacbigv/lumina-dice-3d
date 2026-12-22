import { Dice3D } from './dice3d.js';

/**
 * Custom Element `<dice-3d>` with Shadow DOM encapsulation.
 * Example:
 *   <dice-3d sides="20" color="#b83227" text-color="#f7f1e3" finish="glossy" size="240"></dice-3d>
 */

const OBSERVED_ATTRS = [
  'sides',
  'color',
  'text-color',
  'finish',
  'face-style',
  'size',
  'sound',
  'shadow',
  'auto-rotate',
  'disabled',
  'spin-duration',
];

function parseBool(val, fallback) {
  if (val == null) return fallback;
  if (val === '' || val === 'true' || val === '1') return true;
  if (val === 'false' || val === '0') return false;
  return fallback;
}

export function registerDiceElement(tagName = 'dice-3d') {
  if (typeof window === 'undefined' || typeof customElements === 'undefined') return;
  if (customElements.get(tagName)) return;

  class Dice3DElement extends HTMLElement {
    static get observedAttributes() {
      return OBSERVED_ATTRS;
    }

    constructor() {
      super();
      this._shadow = this.attachShadow({ mode: 'open' });
      this._shadow.innerHTML = `
        <style>
          :host {
            display: inline-block;
            width: var(--dice-size, 220px);
            height: var(--dice-size, 220px);
            position: relative;
            vertical-align: middle;
          }
          .dice-mount {
            width: 100%;
            height: 100%;
          }
        </style>
        <div class="dice-mount" part="stage"></div>
      `;
      this._mount = this._shadow.querySelector('.dice-mount');
      this._instance = null;
    }

    connectedCallback() {
      this._applySize();
      if (!this._instance) {
        this._instance = new Dice3D(this._mount, {
          ...this._readOptions(),
          initialValue: this.hasAttribute('value') ? Number(this.getAttribute('value')) : null,
          onRollStart: (detail) => {
            this.dispatchEvent(new CustomEvent('dice-roll-start', { detail, bubbles: true, composed: true }));
          },
          onRollComplete: (detail) => {
            this.setAttribute('value', String(detail.value));
            this.dispatchEvent(new CustomEvent('dice-roll-end', { detail, bubbles: true, composed: true }));
          },
        });
      } else {
        this._instance.resize();
      }
    }

    disconnectedCallback() {
      if (this._instance) {
        this._instance.destroy();
        this._instance = null;
      }
    }

    attributeChangedCallback(name, oldValue, newValue) {
      if (oldValue === newValue) return;
      if (name === 'size') {
        this._applySize();
        if (this._instance) this._instance.resize();
        return;
      }
      if (this._instance) {
        this._instance.setOptions(this._readOptions());
      }
    }

    _applySize() {
      const sz = this.getAttribute('size');
      if (sz) {
        const cssVal = /^\d+(\.\d+)?$/.test(sz.trim()) ? `${sz.trim()}px` : sz.trim();
        this.style.setProperty('--dice-size', cssVal);
        this.style.width = cssVal;
        this.style.height = cssVal;
      }
    }

    _readOptions() {
      return {
        sides: this.hasAttribute('sides') ? Number(this.getAttribute('sides')) : 6,
        color: this.getAttribute('color') || '#b83227',
        textColor: this.getAttribute('text-color') || '#f7f1e3',
        finish: this.getAttribute('finish') || 'glossy',
        faceStyle: this.getAttribute('face-style') || 'auto',
        sound: parseBool(this.getAttribute('sound'), true),
        shadow: parseBool(this.getAttribute('shadow'), true),
        autoRotate: parseBool(this.getAttribute('auto-rotate'), false),
        disabled: parseBool(this.getAttribute('disabled'), false),
        spinDuration: this.hasAttribute('spin-duration') ? Number(this.getAttribute('spin-duration')) : 1150,
      };
    }

    get value() {
      return this._instance ? this._instance.getValue() : Number(this.getAttribute('value')) || 6;
    }

    roll(targetValue = null) {
      return this._instance ? this._instance.roll(targetValue) : Promise.resolve(this.value);
    }

    setOptions(opts) {
      if (this._instance) this._instance.setOptions(opts);
    }

    resize() {
      if (this._instance) this._instance.resize();
    }
  }

  customElements.define(tagName, Dice3DElement);
}
