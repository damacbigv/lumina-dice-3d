import { buildDiceGeometry } from './geometry.js';
import {
  hexToRgb,
  mat4LookAt,
  mat4Perspective,
  norm3,
  quatForFace,
  quatFromAxisAngle,
  quatIdentity,
  quatMultiply,
  quatNormalize,
  quatSlerp,
  quatToMat4,
  secureRandomInt,
} from './math.js';
import { DICE_FRAG, DICE_VERT, SHADOW_FRAG, SHADOW_VERT } from './shaders.js';
import { buildDiceAtlasCanvas, chooseCellSize } from './textures.js';
import { playRollSequence } from './audio.js';

export const FINISH_MAP = {
  glossy: 0,
  matte: 1,
  metallic: 2,
  marble: 3,
  pearl: 4,
  crystal: 5,
};

const DEFAULT_OPTIONS = {
  sides: 6,
  color: '#b83227',
  textColor: '#f7f1e3',
  finish: 'glossy',
  faceStyle: 'auto', // 'auto' | 'pips' | 'numbers'
  sound: true,
  shadow: true,
  autoRotate: false,
  spinDuration: 1150,
  disabled: false,
  initialValue: null,
  onRollStart: null,
  onRollComplete: null,
  onChange: null,
};

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const msg = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Dice3D shader error: ${msg}`);
  }
  return shader;
}

function createProgram(gl, vertSrc, fragSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const msg = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Dice3D program link error: ${msg}`);
  }
  return prog;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

function notifyNative(event, payload) {
  try {
    if (typeof window !== 'undefined' && window.LuminaNativeBridge) {
      if (event === 'start' && typeof window.LuminaNativeBridge.onRollStart === 'function') {
        window.LuminaNativeBridge.onRollStart(payload.sides);
      } else if (event === 'end' && typeof window.LuminaNativeBridge.onRollComplete === 'function') {
        window.LuminaNativeBridge.onRollComplete(payload.value, payload.sides);
      }
    }
  } catch {
    // Ignore bridge errors in browser contexts
  }
}

export class Dice3D {
  constructor(container, options = {}) {
    if (!container) throw new Error('Dice3D requires a container element.');
    this.container = typeof container === 'string' ? document.querySelector(container) : container;
    if (!this.container) throw new Error('Dice3D container element not found.');

    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.options.sides = Math.max(2, Math.min(100, Math.round(Number(this.options.sides) || 6)));

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'dice-3d-canvas';
    this.canvas.setAttribute('role', 'button');
    this.canvas.setAttribute('tabindex', this.options.disabled ? '-1' : '0');
    this.canvas.setAttribute('aria-label', `3D ${this.options.sides}-sided die. Click or press Enter to roll.`);
    this.canvas.style.cssText =
      'display:block;width:100%;height:100%;cursor:pointer;touch-action:none;user-select:none;-webkit-tap-highlight-color:transparent;outline:none;';

    this.container.appendChild(this.canvas);

    // State
    this.geometry = null;
    this.currentValue = this.options.initialValue != null
      ? Math.max(1, Math.min(this.options.sides, Math.round(this.options.initialValue)))
      : this.options.sides;
    this.currentQuat = quatIdentity();
    this.targetQuat = quatIdentity();
    this.isRolling = false;
    this.rollState = null;
    this.rollPromiseResolve = null;
    this.rippleProgress = 0;
    this.rippleActive = false;
    this.hoverScale = 1.0;
    this.targetHoverScale = 1.0;
    this.lastCellSize = 0;
    this.renderedPx = 220;
    this.rafId = null;
    this.destroyed = false;
    this.startTime = performance.now();
    this.lastFrameTime = this.startTime;

    // Pointer interaction state
    this.pointerDown = false;
    this.pointerId = null;
    this.pointerStart = { x: 0, y: 0, t: 0 };
    this.pointerLast = { x: 0, y: 0, t: 0 };
    this.pointerMoved = false;
    this.dragVelocity = { x: 0, y: 0 };
    this.freeSpinVel = null;

    // Initialize renderer
    this.gl = null;
    this.fallbackCtx = null;
    this.initRenderer();
    this.rebuildGeometryAndAtlas(true);

    // Orient die nicely showing initial face with a slight inviting 3/4 tilt
    this.setFaceInstant(this.currentValue, true);

    // Bind events & resize observer
    this.bindEvents();
    this.resize();
    this.startLoop();
  }

  initRenderer() {
    const attrs = {
      antialias: true,
      alpha: true,
      premultipliedAlpha: false,
      depth: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    };
    let gl = null;
    try {
      gl = this.canvas.getContext('webgl', attrs) || this.canvas.getContext('experimental-webgl', attrs);
    } catch {
      gl = null;
    }

    if (!gl) {
      this.fallbackCtx = this.canvas.getContext('2d');
      return;
    }

    this.gl = gl;
    this.anisoExt =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') ||
      gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
    this.maxTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;

    this.diceProgram = createProgram(gl, DICE_VERT, DICE_FRAG);
    this.diceLocs = {
      aPosition: gl.getAttribLocation(this.diceProgram, 'aPosition'),
      aNormal: gl.getAttribLocation(this.diceProgram, 'aNormal'),
      aUv: gl.getAttribLocation(this.diceProgram, 'aUv'),
      aFaceFlag: gl.getAttribLocation(this.diceProgram, 'aFaceFlag'),
      aLocalPos: gl.getAttribLocation(this.diceProgram, 'aLocalPos'),
      uModel: gl.getUniformLocation(this.diceProgram, 'uModel'),
      uView: gl.getUniformLocation(this.diceProgram, 'uView'),
      uProj: gl.getUniformLocation(this.diceProgram, 'uProj'),
      uAtlas: gl.getUniformLocation(this.diceProgram, 'uAtlas'),
      uColor: gl.getUniformLocation(this.diceProgram, 'uColor'),
      uTextColor: gl.getUniformLocation(this.diceProgram, 'uTextColor'),
      uCameraPos: gl.getUniformLocation(this.diceProgram, 'uCameraPos'),
      uFinish: gl.getUniformLocation(this.diceProgram, 'uFinish'),
      uTime: gl.getUniformLocation(this.diceProgram, 'uTime'),
    };

    this.shadowProgram = createProgram(gl, SHADOW_VERT, SHADOW_FRAG);
    this.shadowLocs = {
      aPos: gl.getAttribLocation(this.shadowProgram, 'aPos'),
      uView: gl.getUniformLocation(this.shadowProgram, 'uView'),
      uProj: gl.getUniformLocation(this.shadowProgram, 'uProj'),
      uScale: gl.getUniformLocation(this.shadowProgram, 'uScale'),
      uOffset: gl.getUniformLocation(this.shadowProgram, 'uOffset'),
      uOpacity: gl.getUniformLocation(this.shadowProgram, 'uOpacity'),
      uRippleProgress: gl.getUniformLocation(this.shadowProgram, 'uRippleProgress'),
      uRippleColor: gl.getUniformLocation(this.shadowProgram, 'uRippleColor'),
    };

    // Static shadow quad buffer
    this.shadowBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.shadowBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    // Dynamic dice buffers
    this.posBuf = gl.createBuffer();
    this.normBuf = gl.createBuffer();
    this.uvBuf = gl.createBuffer();
    this.flagBuf = gl.createBuffer();
    this.localBuf = gl.createBuffer();
    this.idxBuf = gl.createBuffer();
    this.atlasTex = gl.createTexture();

    this.cameraPos = [0, 0, 4.15];
    this.viewMat = mat4LookAt(this.cameraPos, [0, 0, 0], [0, 1, 0]);
    this.projMat = mat4Perspective((38 * Math.PI) / 180, 1, 0.1, 30);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  rebuildGeometryAndAtlas(forceAtlas = false) {
    const sidesChanged = !this.geometry || this.geometry.sides !== this.options.sides;
    if (sidesChanged) {
      this.geometry = buildDiceGeometry(this.options.sides);
      if (this.gl) {
        const gl = this.gl;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
        gl.bufferData(gl.ARRAY_BUFFER, this.geometry.positions, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.normBuf);
        gl.bufferData(gl.ARRAY_BUFFER, this.geometry.normals, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuf);
        gl.bufferData(gl.ARRAY_BUFFER, this.geometry.uvs, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.flagBuf);
        gl.bufferData(gl.ARRAY_BUFFER, this.geometry.faceFlags, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.localBuf);
        gl.bufferData(gl.ARRAY_BUFFER, this.geometry.localPos, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuf);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.geometry.indices, gl.STATIC_DRAW);
        this.indexCount = this.geometry.indices.length;
      }
      if (this.currentValue > this.options.sides) {
        this.currentValue = this.options.sides;
      }
      this.canvas.setAttribute(
        'aria-label',
        `3D ${this.options.sides}-sided die showing ${this.currentValue}. Click or press Enter to roll.`
      );
    }

    if (this.gl) {
      const targetCell = chooseCellSize(
        this.geometry.sides,
        this.geometry.atlasCols,
        this.geometry.atlasRows,
        this.renderedPx,
        this.maxTexSize
      );
      if (forceAtlas || sidesChanged || targetCell !== this.lastCellSize) {
        this.rebuildAtlasTexture(targetCell);
      }
    }
  }

  rebuildAtlasTexture(cellSize) {
    const gl = this.gl;
    if (!gl || !this.geometry) return;
    this.lastCellSize = cellSize;
    const atlasCanvas = buildDiceAtlasCanvas(this.geometry, this.options.faceStyle, cellSize);

    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);

    // Check power-of-two for mipmaps in WebGL1
    const isPOT = (n) => (n & (n - 1)) === 0;
    if (isPOT(atlasCanvas.width) && isPOT(atlasCanvas.height)) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    if (this.anisoExt) {
      const maxAniso = gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1;
      gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAniso));
    }
  }

  findFaceByValue(val) {
    const clamped = Math.max(1, Math.min(this.options.sides, Math.round(val)));
    return this.geometry.faces.find((f) => f.value === clamped) || this.geometry.faces[0];
  }

  setFaceInstant(value, invitingTilt = false) {
    const face = this.findFaceByValue(value);
    this.currentValue = face.value;
    let q = quatForFace(face);
    if (invitingTilt) {
      // Gentle 3/4 showcase tilt so 3D bevels and neighboring faces read immediately
      const tiltY = quatFromAxisAngle([0, 1, 0], -0.30);
      const tiltX = quatFromAxisAngle([1, 0, 0], 0.24);
      q = quatNormalize(quatMultiply(tiltX, quatMultiply(tiltY, q)));
    }
    this.currentQuat = q;
    this.targetQuat = q;
    this.rollState = null;
    this.isRolling = false;
    this.freeSpinVel = null;
    this.canvas.setAttribute(
      'aria-label',
      `3D ${this.options.sides}-sided die showing ${this.currentValue}. Click or press Enter to roll.`
    );
  }

  /**
   * Triggers a lively physical 3D spin landing cleanly on `targetValue` (or a secure random value).
   * Returns a Promise resolving to the rolled face number.
   */
  roll(targetValue = null, customSpinAxis = null) {
    if (this.destroyed || this.options.disabled) {
      return Promise.resolve(this.currentValue);
    }

    // If a roll is already active, cancel previous promise cleanly and start fresh
    if (this.rollPromiseResolve) {
      this.rollPromiseResolve(this.currentValue);
      this.rollPromiseResolve = null;
    }

    const rolled =
      targetValue != null
        ? Math.max(1, Math.min(this.options.sides, Math.round(targetValue)))
        : secureRandomInt(this.options.sides) + 1;

    const targetFace = this.findFaceByValue(rolled);
    const endQuat = quatForFace(targetFace);
    const startQuat = this.currentQuat.slice();

    // Pick a rich dynamic tumble axis
    let axis;
    if (customSpinAxis && Math.hypot(customSpinAxis[0], customSpinAxis[1]) > 0.05) {
      axis = norm3([customSpinAxis[0], customSpinAxis[1], (Math.random() - 0.5) * 0.65]);
    } else {
      const a = Math.random() * Math.PI * 2;
      axis = norm3([Math.cos(a) * 0.85, Math.sin(a) * 0.85, (Math.random() - 0.5) * 0.9]);
    }

    const duration = Math.max(450, Number(this.options.spinDuration) || 1150);
    const spins = 2.4 + Math.random() * 1.4; // Full 3D rotations

    this.isRolling = true;
    this.freeSpinVel = null;
    this.currentValue = rolled;
    this.targetQuat = endQuat;
    this.rippleActive = false;
    this.rippleProgress = 0;

    this.rollState = {
      startTime: performance.now(),
      duration,
      startQuat,
      endQuat,
      axis,
      totalSpinAngle: spins * Math.PI * 2,
      secondaryAxis: norm3([axis[1], -axis[0], 0.45]),
      secondaryAngle: (1.2 + Math.random() * 0.8) * Math.PI * 2,
    };

    if (this.options.sound) {
      playRollSequence(duration);
    }
    notifyNative('start', { sides: this.options.sides });
    if (typeof this.options.onRollStart === 'function') {
      this.options.onRollStart({ sides: this.options.sides });
    }

    return new Promise((resolve) => {
      this.rollPromiseResolve = resolve;
    });
  }

  setOptions(partial = {}) {
    const prevSides = this.options.sides;
    const prevStyle = this.options.faceStyle;
    const prevDisabled = this.options.disabled;

    Object.assign(this.options, partial);
    this.options.sides = Math.max(2, Math.min(100, Math.round(Number(this.options.sides) || 6)));

    if (this.options.disabled !== prevDisabled) {
      this.canvas.setAttribute('tabindex', this.options.disabled ? '-1' : '0');
      this.canvas.style.cursor = this.options.disabled ? 'default' : 'pointer';
    }

    const sidesChanged = this.options.sides !== prevSides;
    const styleChanged = this.options.faceStyle !== prevStyle;

    if (sidesChanged || styleChanged) {
      this.rebuildGeometryAndAtlas(styleChanged);
      if (sidesChanged) {
        this.setFaceInstant(this.options.sides, true);
      }
    }

    if (typeof this.options.onChange === 'function') {
      this.options.onChange({ ...this.options, value: this.currentValue });
    }
  }

  getValue() {
    return this.currentValue;
  }

  getOptions() {
    return { ...this.options };
  }

  resize() {
    if (this.destroyed) return;
    const rect = this.container.getBoundingClientRect();
    const cssW = Math.max(1, rect.width || this.container.clientWidth || 220);
    const cssH = Math.max(1, rect.height || this.container.clientHeight || 220);
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const renderScale = cssW <= 600 && cssH <= 600 ? Math.max(dpr, 2.0) : dpr;
    const pixelW = Math.max(1, Math.min(1800, Math.round(cssW * renderScale)));
    const pixelH = Math.max(1, Math.min(1800, Math.round(cssH * renderScale)));

    if (this.canvas.width !== pixelW || this.canvas.height !== pixelH) {
      this.canvas.width = pixelW;
      this.canvas.height = pixelH;
    }

    const minDim = Math.min(pixelW, pixelH);
    const bucketChanged = Math.abs(minDim - this.renderedPx) > 36;
    this.renderedPx = minDim;

    if (this.gl) {
      this.gl.viewport(0, 0, pixelW, pixelH);
      const aspect = pixelW / pixelH;
      this.projMat = mat4Perspective((38 * Math.PI) / 180, aspect, 0.1, 30);
      // Adjust camera slightly for wide or narrow aspect ratios so the die always fills frame crisply
      const camDist = aspect < 1 ? 4.15 / Math.max(0.55, aspect) : 4.15;
      this.cameraPos = [0, 0, camDist];
      this.viewMat = mat4LookAt(this.cameraPos, [0, 0, 0], [0, 1, 0]);
      if (bucketChanged) {
        this.rebuildGeometryAndAtlas(false);
      }
    }
  }

  bindEvents() {
    this._onPointerDown = (e) => {
      if (this.options.disabled) return;
      this.pointerDown = true;
      this.pointerId = e.pointerId;
      this.pointerMoved = false;
      this.pointerStart = { x: e.clientX, y: e.clientY, t: performance.now() };
      this.pointerLast = { ...this.pointerStart };
      this.dragVelocity = { x: 0, y: 0 };
      this.freeSpinVel = null;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if unavailable
      }
    };

    this._onPointerMove = (e) => {
      if (!this.pointerDown || e.pointerId !== this.pointerId) return;
      const dx = e.clientX - this.pointerLast.x;
      const dy = e.clientY - this.pointerLast.y;
      const totalDist = Math.hypot(e.clientX - this.pointerStart.x, e.clientY - this.pointerStart.y);
      const now = performance.now();
      const dt = Math.max(4, now - this.pointerLast.t);

      if (totalDist > 7) {
        this.pointerMoved = true;
        if (!this.isRolling) {
          // Orbit die smoothly under finger/cursor
          const sens = 0.011;
          const qy = quatFromAxisAngle([0, 1, 0], dx * sens);
          const qx = quatFromAxisAngle([1, 0, 0], dy * sens);
          this.currentQuat = quatNormalize(quatMultiply(qx, quatMultiply(qy, this.currentQuat)));
        }
      }
      this.dragVelocity = { x: dx / dt, y: dy / dt };
      this.pointerLast = { x: e.clientX, y: e.clientY, t: now };
    };

    this._onPointerUp = (e) => {
      if (!this.pointerDown || e.pointerId !== this.pointerId) return;
      this.pointerDown = false;
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      const elapsed = performance.now() - this.pointerStart.t;
      const speed = Math.hypot(this.dragVelocity.x, this.dragVelocity.y);

      if (!this.pointerMoved && elapsed < 450) {
        // Crisp click / tap -> roll!
        this.roll();
      } else if (speed > 0.55) {
        // Energetic flick -> roll along flick direction!
        this.roll(null, [this.dragVelocity.y, this.dragVelocity.x]);
      }
    };

    this._onPointerEnter = () => {
      if (!this.options.disabled) this.targetHoverScale = 1.04;
    };
    this._onPointerLeave = () => {
      this.targetHoverScale = 1.0;
    };
    this._onKeyDown = (e) => {
      if (this.options.disabled) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.roll();
      }
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    this.canvas.addEventListener('pointerenter', this._onPointerEnter);
    this.canvas.addEventListener('pointerleave', this._onPointerLeave);
    this.canvas.addEventListener('keydown', this._onKeyDown);

    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this.resize());
      this._resizeObserver.observe(this.container);
    } else {
      this._onWindowResize = () => this.resize();
      window.addEventListener('resize', this._onWindowResize);
    }
  }

  startLoop() {
    const tick = (now) => {
      if (this.destroyed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.update(now, dt);
      this.render(now);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  update(now, dt) {
    // Smooth hover lift scaling
    this.hoverScale += (this.targetHoverScale - this.hoverScale) * Math.min(1, dt * 10);

    // Advance landing ripple ring
    if (this.rippleActive) {
      this.rippleProgress += dt * 1.9;
      if (this.rippleProgress >= 1.0) {
        this.rippleActive = false;
        this.rippleProgress = 0;
      }
    }

    if (this.isRolling && this.rollState) {
      const rs = this.rollState;
      const rawT = (now - rs.startTime) / rs.duration;
      if (rawT >= 1.0) {
        this.currentQuat = rs.endQuat.slice();
        this.isRolling = false;
        this.rollState = null;
        this.rippleActive = true;
        this.rippleProgress = 0.001;
        this.liftY = 0;
        this.bounceScale = 1.0;

        this.canvas.setAttribute(
          'aria-label',
          `3D ${this.options.sides}-sided die showing ${this.currentValue}. Click or press Enter to roll.`
        );
        notifyNative('end', { value: this.currentValue, sides: this.options.sides });
        if (typeof this.options.onRollComplete === 'function') {
          this.options.onRollComplete({ value: this.currentValue, sides: this.options.sides });
        }
        if (this.rollPromiseResolve) {
          const done = this.rollPromiseResolve;
          this.rollPromiseResolve = null;
          done(this.currentValue);
        }
      } else {
        // Blend energetic tumble into exact spring-damped landing orientation
        const spinT = easeOutQuart(rawT);
        const remainAngle = (1 - spinT) * rs.totalSpinAngle;
        const remainSec = (1 - easeOutCubic(rawT)) * rs.secondaryAngle;

        const qSpin1 = quatFromAxisAngle(rs.axis, remainAngle);
        const qSpin2 = quatFromAxisAngle(rs.secondaryAxis, remainSec);
        const tumbling = quatNormalize(quatMultiply(qSpin1, quatMultiply(qSpin2, rs.endQuat)));

        // Smooth handoff during final 22% so it lands crisply without snap
        const settleT = rawT < 0.7 ? 0 : Math.pow((rawT - 0.7) / 0.3, 1.5);
        this.currentQuat = quatSlerp(tumbling, rs.endQuat, settleT);

        // Parabolic bounce arc in vertical Y + subtle pop scale
        const arc = Math.sin(Math.min(1, rawT * 1.15) * Math.PI);
        const miniBounce = rawT > 0.76 ? Math.sin(((rawT - 0.76) / 0.24) * Math.PI) * 0.14 : 0;
        this.liftY = arc * 0.34 + miniBounce * 0.16;
        this.bounceScale = 1.0 + arc * 0.10 + miniBounce * 0.04;
      }
    } else {
      this.liftY = 0;
      this.bounceScale = 1.0;

      if (this.options.autoRotate && !this.pointerDown) {
        const autoQ = quatFromAxisAngle([0.2, 1, 0.08], dt * 0.55);
        this.currentQuat = quatNormalize(quatMultiply(autoQ, this.currentQuat));
      }
    }
  }

  render(now) {
    if (this.gl) {
      this.renderWebGL(now);
    } else if (this.fallbackCtx) {
      this.renderFallback2D();
    }
  }

  renderWebGL(now) {
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const tSec = (now - this.startTime) / 1000;
    const baseRgb = hexToRgb(this.options.color);
    const textRgb = hexToRgb(this.options.textColor, [0.97, 0.95, 0.89]);

    // Grounded contact shadow & landing ripple ring
    if (this.options.shadow || this.rippleActive) {
      gl.useProgram(this.shadowProgram);
      gl.depthMask(false);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.shadowBuf);
      gl.enableVertexAttribArray(this.shadowLocs.aPos);
      gl.vertexAttribPointer(this.shadowLocs.aPos, 2, gl.FLOAT, false, 0, 0);

      gl.uniformMatrix4fv(this.shadowLocs.uView, false, this.viewMat);
      gl.uniformMatrix4fv(this.shadowLocs.uProj, false, this.projMat);

      const liftNorm = Math.min(1, (this.liftY || 0) / 0.45);
      const sx = 1.02 + liftNorm * 0.24;
      const sy = 0.28 + liftNorm * 0.09;
      gl.uniform2f(this.shadowLocs.uScale, sx, sy);
      gl.uniform3f(this.shadowLocs.uOffset, 0, -1.16, 0);
      gl.uniform1f(this.shadowLocs.uOpacity, this.options.shadow ? 0.44 - liftNorm * 0.16 : 0.0);
      gl.uniform1f(this.shadowLocs.uRippleProgress, this.rippleActive ? this.rippleProgress : 0.0);
      gl.uniform3f(this.shadowLocs.uRippleColor, baseRgb[0], baseRgb[1], baseRgb[2]);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.depthMask(true);
    }

    // Subtle idle breathing float
    const idleFloatY = this.isRolling ? 0 : Math.sin(tSec * 2.1) * 0.032;
    const totalY = idleFloatY + (this.liftY || 0);
    const totalScale = 0.98 * this.hoverScale * (this.bounceScale || 1.0);

    const modelMat = quatToMat4(this.currentQuat, 0, totalY, 0, totalScale);

    gl.useProgram(this.diceProgram);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.enableVertexAttribArray(this.diceLocs.aPosition);
    gl.vertexAttribPointer(this.diceLocs.aPosition, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.normBuf);
    gl.enableVertexAttribArray(this.diceLocs.aNormal);
    gl.vertexAttribPointer(this.diceLocs.aNormal, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuf);
    gl.enableVertexAttribArray(this.diceLocs.aUv);
    gl.vertexAttribPointer(this.diceLocs.aUv, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.flagBuf);
    gl.enableVertexAttribArray(this.diceLocs.aFaceFlag);
    gl.vertexAttribPointer(this.diceLocs.aFaceFlag, 1, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.localBuf);
    gl.enableVertexAttribArray(this.diceLocs.aLocalPos);
    gl.vertexAttribPointer(this.diceLocs.aLocalPos, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuf);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);

    gl.uniformMatrix4fv(this.diceLocs.uModel, false, modelMat);
    gl.uniformMatrix4fv(this.diceLocs.uView, false, this.viewMat);
    gl.uniformMatrix4fv(this.diceLocs.uProj, false, this.projMat);
    gl.uniform1i(this.diceLocs.uAtlas, 0);
    gl.uniform3f(this.diceLocs.uColor, baseRgb[0], baseRgb[1], baseRgb[2]);
    gl.uniform3f(this.diceLocs.uTextColor, textRgb[0], textRgb[1], textRgb[2]);
    gl.uniform3f(this.diceLocs.uCameraPos, this.cameraPos[0], this.cameraPos[1], this.cameraPos[2]);
    gl.uniform1i(this.diceLocs.uFinish, FINISH_MAP[this.options.finish] ?? 0);
    gl.uniform1f(this.diceLocs.uTime, tSec);

    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
  }

  renderFallback2D() {
    const ctx = this.fallbackCtx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);
    const size = Math.min(w, h) * 0.68;
    const r = size * 0.2;
    const x = (w - size) / 2;
    const y = (h - size) / 2;

    ctx.fillStyle = this.options.color;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, size, size, r);
    else ctx.rect(x, y, size, size);
    ctx.fill();

    ctx.fillStyle = this.options.textColor;
    ctx.font = `700 ${Math.round(size * 0.44)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(this.currentValue), w / 2, h / 2);
  }

  destroy() {
    this.destroyed = true;
    if (this.rafId != null) cancelAnimationFrame(this.rafId);

    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('pointerenter', this._onPointerEnter);
    this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
    this.canvas.removeEventListener('keydown', this._onKeyDown);

    if (this._resizeObserver) this._resizeObserver.disconnect();
    if (this._onWindowResize) window.removeEventListener('resize', this._onWindowResize);

    if (this.gl) {
      const gl = this.gl;
      gl.deleteBuffer(this.posBuf);
      gl.deleteBuffer(this.normBuf);
      gl.deleteBuffer(this.uvBuf);
      gl.deleteBuffer(this.flagBuf);
      gl.deleteBuffer(this.localBuf);
      gl.deleteBuffer(this.idxBuf);
      gl.deleteBuffer(this.shadowBuf);
      gl.deleteTexture(this.atlasTex);
      gl.deleteProgram(this.diceProgram);
      gl.deleteProgram(this.shadowProgram);
    }

    if (this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
  }
}
