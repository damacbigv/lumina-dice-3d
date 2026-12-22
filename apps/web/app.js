(function () {
  'use strict';

  const SWATCHES = [
    { name: 'Crimson Enamel', color: '#b83227', text: '#f7f1e3' },
    { name: 'Emerald Jade', color: '#1e6b52', text: '#f2ead6' },
    { name: 'Sapphire Glass', color: '#1f4e8c', text: '#eef4ff' },
    { name: 'Obsidian Gold', color: '#1e2024', text: '#d8b268' },
    { name: 'Ivory Bone', color: '#ece5d6', text: '#24211c' },
    { name: 'Amber Resin', color: '#c87d28', text: '#fff8ec' },
    { name: 'Brushed Copper', color: '#a85a3b', text: '#f8efe6' },
    { name: 'Slate Mist', color: '#566270', text: '#f3f5f7' },
  ];

  const state = {
    sides: 20,
    color: '#b83227',
    textColor: '#f7f1e3',
    finish: 'glossy',
    faceStyle: 'pips',
    size: window.innerWidth <= 560 ? 220 : 280,
    sound: true,
    shadow: true,
    autoRotate: false,
    embedLang: 'html',
    history: [],
    trayDice: [],
  };

  // DOM Elements
  const diceEl = document.getElementById('studio-dice');
  const diceFrame = document.getElementById('studio-dice-frame');
  const rollBtn = document.getElementById('roll-btn');
  const rollValEl = document.getElementById('roll-result-value');
  const rollDieEl = document.getElementById('roll-result-die');
  const resReadout = document.getElementById('resolution-readout');
  const sidesReadout = document.getElementById('sides-readout');
  const sizeReadout = document.getElementById('size-readout');
  const historyStrip = document.getElementById('history-strip');
  const customSidesRange = document.getElementById('custom-sides-range');
  const customSidesInput = document.getElementById('custom-sides-input');
  const faceStyleGroup = document.getElementById('face-style-group');
  const sizeSlider = document.getElementById('size-slider');
  const bodyColorInput = document.getElementById('body-color-input');
  const textColorInput = document.getElementById('text-color-input');
  const swatchContainer = document.getElementById('color-swatches');
  const toggleSound = document.getElementById('toggle-sound');
  const toggleShadow = document.getElementById('toggle-shadow');
  const toggleRotate = document.getElementById('toggle-rotate');
  const themeToggle = document.getElementById('theme-toggle');
  const themeIconSun = document.getElementById('theme-icon-sun');
  const themeIconMoon = document.getElementById('theme-icon-moon');
  const trayGrid = document.getElementById('tray-grid');
  const quickTotalEl = document.getElementById('quick-total-value');
  const embedFilename = document.getElementById('embed-filename');
  const embedCodeBlock = document.getElementById('embed-code-block');
  const copyCodeBtn = document.getElementById('copy-code-btn');

  // Build luxury swatch row
  SWATCHES.forEach((sw) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch' + (sw.color === state.color ? ' active' : '');
    btn.style.background = sw.color;
    btn.title = sw.name;
    btn.setAttribute('aria-label', sw.name);
    btn.dataset.color = sw.color;
    btn.dataset.text = sw.text;
    btn.addEventListener('click', () => {
      state.color = sw.color;
      state.textColor = sw.text;
      bodyColorInput.value = sw.color;
      textColorInput.value = sw.text;
      syncStudio();
    });
    swatchContainer.appendChild(btn);
  });

  function syncStudio() {
    diceEl.setAttribute('sides', String(state.sides));
    diceEl.setAttribute('color', state.color);
    diceEl.setAttribute('text-color', state.textColor);
    diceEl.setAttribute('finish', state.finish);
    diceEl.setAttribute('face-style', state.sides === 6 ? state.faceStyle : 'numbers');
    diceEl.setAttribute('size', String(state.size));
    diceEl.setAttribute('sound', String(state.sound));
    diceEl.setAttribute('shadow', String(state.shadow));
    diceEl.setAttribute('auto-rotate', String(state.autoRotate));

    diceFrame.style.width = `${state.size}px`;
    diceFrame.style.height = `${state.size}px`;

    // Sync labels
    sidesReadout.textContent = String(state.sides);
    sizeReadout.textContent = `${state.size} px`;
    rollDieEl.textContent = `d${state.sides}`;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const backing = Math.round(state.size * dpr);
    resReadout.textContent = `D${state.sides} · ${state.size}px (${backing}px @${dpr.toFixed(dpr % 1 ? 1 : 0)}×)`;
    customSidesRange.value = String(state.sides);
    customSidesInput.value = String(state.sides);
    sizeSlider.value = String(state.size);

    // Show D6 pips/numbers switch only when sides === 6
    faceStyleGroup.classList.toggle('hidden', state.sides !== 6);

    // Active button states
    document.querySelectorAll('#sides-presets .seg-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.sides) === state.sides);
    });
    document.querySelectorAll('#size-presets .seg-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.size) === state.size);
    });
    document.querySelectorAll('#finish-buttons .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.finish === state.finish);
    });
    document.querySelectorAll('#face-style-buttons .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.style === state.faceStyle);
    });
    swatchContainer.querySelectorAll('.swatch').forEach((b) => {
      b.classList.toggle('active', b.dataset.color.toLowerCase() === state.color.toLowerCase());
    });

    // Update current readout value cleanly after side change
    setTimeout(() => {
      if (!diceEl._instance || !diceEl._instance.isRolling) {
        rollValEl.textContent = String(diceEl.value);
      }
    }, 0);

    updateEmbedSnippet();
  }

  function renderHistory() {
    historyStrip.innerHTML = '';
    state.history.slice(0, 8).forEach((entry, idx) => {
      const chip = document.createElement('span');
      chip.className = 'history-chip' + (idx === 0 ? ' latest' : '');
      chip.textContent = `${entry.value}`;
      chip.title = `d${entry.sides} rolled ${entry.value}`;
      historyStrip.appendChild(chip);
    });
  }

  // Studio Dice Events
  diceEl.addEventListener('dice-roll-start', () => {
    rollValEl.classList.add('rolling');
  });

  diceEl.addEventListener('dice-roll-end', (e) => {
    const { value, sides } = e.detail;
    rollValEl.textContent = String(value);
    rollValEl.classList.remove('rolling');
    state.history.unshift({ value, sides });
    if (state.history.length > 12) state.history.pop();
    renderHistory();
  });

  rollBtn.addEventListener('click', () => {
    diceEl.roll();
  });

  // View navigation
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const view = tab.dataset.view;
      document.querySelectorAll('.nav-tab').forEach((t) => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('.view').forEach((sec) => {
        sec.classList.toggle('active', sec.id === `view-${view}`);
      });
      if (view === 'studio') {
        requestAnimationFrame(() => diceEl.resize());
      } else if (view === 'quick') {
        if (state.trayDice.length === 0) loadTrayPreset([20]);
        requestAnimationFrame(() => {
          state.trayDice.forEach((d) => d.el.resize());
        });
      } else if (view === 'embed') {
        updateEmbedSnippet();
      }
    });
  });

  // Studio Controls
  document.querySelectorAll('#sides-presets .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.sides = Number(btn.dataset.sides);
      syncStudio();
    });
  });

  function setCustomSides(val) {
    const clamped = Math.max(2, Math.min(100, Math.round(Number(val) || 6)));
    state.sides = clamped;
    syncStudio();
  }

  customSidesRange.addEventListener('input', (e) => setCustomSides(e.target.value));
  customSidesInput.addEventListener('change', (e) => setCustomSides(e.target.value));

  document.querySelectorAll('#face-style-buttons .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.faceStyle = btn.dataset.style;
      syncStudio();
    });
  });

  sizeSlider.addEventListener('input', (e) => {
    state.size = Number(e.target.value);
    syncStudio();
  });

  document.querySelectorAll('#size-presets .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.size = Number(btn.dataset.size);
      syncStudio();
    });
  });

  document.querySelectorAll('#finish-buttons .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.finish = btn.dataset.finish;
      syncStudio();
    });
  });

  bodyColorInput.addEventListener('input', (e) => {
    state.color = e.target.value;
    syncStudio();
  });

  textColorInput.addEventListener('input', (e) => {
    state.textColor = e.target.value;
    syncStudio();
  });

  toggleSound.addEventListener('change', (e) => {
    state.sound = e.target.checked;
    syncStudio();
  });

  toggleShadow.addEventListener('change', (e) => {
    state.shadow = e.target.checked;
    syncStudio();
  });

  toggleRotate.addEventListener('change', (e) => {
    state.autoRotate = e.target.checked;
    syncStudio();
  });

  // Theme Toggle
  themeToggle.addEventListener('click', () => {
    const isLight = document.body.classList.toggle('theme-light');
    themeIconSun.classList.toggle('hidden', isLight);
    themeIconMoon.classList.toggle('hidden', !isLight);
    try {
      if (window.LuminaNativeBridge && typeof window.LuminaNativeBridge.setTheme === 'function') {
        window.LuminaNativeBridge.setTheme(isLight);
      }
    } catch {
      // Ignore bridge errors in standard browsers
    }
  });

  // --- QUICK DRAW TRAY ---
  function updateTrayTotal() {
    const sum = state.trayDice.reduce((acc, item) => acc + (Number(item.value) || 0), 0);
    quickTotalEl.textContent = String(sum);
  }

  function resizeTrayDice() {
    const dieSize = state.trayDice.length >= 5 ? 152 : 170;
    state.trayDice.forEach((item) => {
      item.el.setAttribute('size', String(dieSize));
    });
  }

  function loadTrayPreset(sidesList) {
    trayGrid.innerHTML = '';
    state.trayDice = [];
    const targetSize = sidesList.length >= 5 ? 152 : 170;
    sidesList.slice(0, 6).forEach((sides, idx) => addDieToTray(sides, idx, targetSize));
    updateTrayTotal();
  }

  function addDieToTray(sides, colorIdx = null, forcedSize = null) {
    if (state.trayDice.length >= 6) return;
    const palette = SWATCHES[(colorIdx ?? state.trayDice.length) % SWATCHES.length];
    const slot = document.createElement('div');
    slot.className = 'tray-slot';

    const el = document.createElement('dice-3d');
    const dieSize = forcedSize ?? (state.trayDice.length + 1 >= 5 ? 152 : 170);
    el.setAttribute('sides', String(sides));
    el.setAttribute('color', sides === state.sides ? state.color : palette.color);
    el.setAttribute('text-color', sides === state.sides ? state.textColor : palette.text);
    el.setAttribute('finish', state.finish);
    el.setAttribute('size', String(dieSize));
    el.setAttribute('sound', String(state.sound));
    el.setAttribute('shadow', 'true');
    el.setAttribute('value', String(sides));

    const meta = document.createElement('div');
    meta.className = 'tray-slot-meta';
    const valSpan = document.createElement('span');
    valSpan.className = 'tray-slot-val';
    valSpan.textContent = String(sides);

    const typeSpan = document.createElement('span');
    typeSpan.textContent = `d${sides}`;

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'tray-remove';
    removeBtn.title = 'Remove die';
    removeBtn.textContent = '×';

    const record = { el, sides, value: sides, valSpan };
    el.addEventListener('dice-roll-end', (e) => {
      record.value = e.detail.value;
      valSpan.textContent = String(e.detail.value);
      updateTrayTotal();
    });

    removeBtn.addEventListener('click', () => {
      const idx = state.trayDice.indexOf(record);
      if (idx !== -1) state.trayDice.splice(idx, 1);
      slot.remove();
      resizeTrayDice();
      updateTrayTotal();
    });

    meta.append(typeSpan, valSpan, removeBtn);
    slot.append(el, meta);
    trayGrid.appendChild(slot);
    state.trayDice.push(record);
    if (!forcedSize) resizeTrayDice();
    updateTrayTotal();
  }

  document.querySelectorAll('#quick-presets .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#quick-presets .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const list = btn.dataset.preset.split(',').map(Number);
      loadTrayPreset(list);
    });
  });

  document.getElementById('quick-add-btn').addEventListener('click', () => {
    addDieToTray(state.sides);
  });

  document.getElementById('quick-roll-all-btn').addEventListener('click', () => {
    state.trayDice.forEach((item, i) => {
      setTimeout(() => item.el.roll(), i * 55);
    });
  });

  // --- EMBED SNIPPET GENERATOR ---
  function getSnippet(lang) {
    const { sides, color, textColor, finish, size, faceStyle } = state;
    const faceAttr = sides === 6 ? `\n  face-style="${faceStyle}"` : '';

    if (lang === 'html') {
      return {
        filename: 'index.html',
        code: `<!-- Drop in the zero-dependency 3D Dice bundle -->
<script src="./dice-3d.umd.js"></script>

<!-- Configure sides, colors, finish, and crisp size -->
<dice-3d
  id="my-die"
  sides="${sides}"
  color="${color}"
  text-color="${textColor}"
  finish="${finish}"${faceAttr}
  size="${size}"
  sound="true"
  shadow="true"
></dice-3d>

<script>
  const die = document.getElementById('my-die');
  die.addEventListener('dice-roll-end', (e) => {
    console.log('Rolled:', e.detail.value, 'of', e.detail.sides);
  });

  // Trigger a roll programmatically (omit arg for secure random)
  // die.roll();
  // die.roll(${Math.max(1, Math.min(sides, Math.ceil(sides / 2)))}); // Deterministic multiplayer result
</script>`,
      };
    }

    if (lang === 'esm') {
      return {
        filename: 'game.js',
        code: `import { Dice3D } from './dist/dice-3d.js';

const container = document.getElementById('dice-slot');
const die = new Dice3D(container, {
  sides: ${sides},
  color: '${color}',
  textColor: '${textColor}',
  finish: '${finish}',${sides === 6 ? `\n  faceStyle: '${faceStyle}',` : ''}
  sound: true,
  shadow: true,
  onRollComplete: ({ value, sides }) => {
    console.log(\`Player rolled \${value} on d\${sides}\`);
  },
});

// Resize container anytime — WebGL canvas & textures stay razor sharp
container.style.width = '${size}px';
container.style.height = '${size}px';

// Async roll API returns a Promise with the exact rolled value
const result = await die.roll();

// Live update options without rebuilding WebGL context
die.setOptions({ color: '#1e6b52', finish: 'marble' });`,
      };
    }

    if (lang === 'react') {
      return {
        filename: 'DiceWidget.tsx',
        code: `import { useEffect, useRef } from 'react';
import { Dice3D, type DiceFinish } from 'lumina-dice-3d';

interface Props {
  sides?: number;
  color?: string;
  textColor?: string;
  finish?: DiceFinish;
  size?: number;
  onRoll?: (value: number) => void;
}

export function DiceWidget({
  sides = ${sides},
  color = '${color}',
  textColor = '${textColor}',
  finish = '${finish}',
  size = ${size},
  onRoll,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const diceRef = useRef<Dice3D | null>(null);

  useEffect(() => {
    if (!hostRef.current) return;
    diceRef.current = new Dice3D(hostRef.current, {
      sides,
      color,
      textColor,
      finish,
      onRollComplete: ({ value }) => onRoll?.(value),
    });
    return () => diceRef.current?.destroy();
  }, []);

  useEffect(() => {
    diceRef.current?.setOptions({ sides, color, textColor, finish });
  }, [sides, color, textColor, finish]);

  return <div ref={hostRef} style={{ width: size, height: size }} />;
}`,
      };
    }

    if (lang === 'android') {
      return {
        filename: 'GameActivity.java',
        code: `// 1. Copy Dice3DView.java & assets/www/ from apps/android/ into your project.
// 2. Add Dice3DView programmatically or in XML layout:

Dice3DView dice = new Dice3DView(this);
dice.configure(${sides}, "${color}", "${textColor}", "${finish}");
dice.setOnRollResultListener((value, sides) -> {
    runOnUiThread(() -> {
        Toast.makeText(this, "Rolled " + value + " (d" + sides + ")", Toast.LENGTH_SHORT).show();
    });
});

// Add at any dp size — hardware-accelerated WebGL scales cleanly
int sizePx = (int) (Math.min(${size}, 320) * getResources().getDisplayMetrics().density);
rootLayout.addView(dice, new FrameLayout.LayoutParams(sizePx, sizePx, Gravity.CENTER));

// Trigger roll from native game logic (with automatic haptic feedback!)
dice.roll();`,
      };
    }

    return {
      filename: 'DiceView.swift',
      code: `import SwiftUI
import WebKit

struct Dice3DView: UIViewRepresentable {
    var sides: Int = ${sides}
    var color: String = "${color}"
    var textColor: String = "${textColor}"
    var finish: String = "${finish}"
    var onRoll: ((Int) -> Void)?

    func makeCoordinator() -> Coordinator { Coordinator(onRoll: onRoll) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.userContentController.add(context.coordinator, name: "diceResult")
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .clear
        let html = """
        <!doctype html><html><body style="margin:0;background:transparent;display:grid;place-items:center;height:100vh">
        <dice-3d id="d" sides="\\(sides)" color="\\(color)" text-color="\\(textColor)" finish="\\(finish)" size="100vmin"></dice-3d>
        <script src="dice-3d.umd.js"></script>
        <script>
          document.getElementById('d').addEventListener('dice-roll-end', e =>
            window.webkit.messageHandlers.diceResult.postMessage(e.detail.value));
        </script></body></html>
        """
        webView.loadHTMLString(html, baseURL: Bundle.main.resourceURL)
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler {
        let onRoll: ((Int) -> Void)?
        init(onRoll: ((Int) -> Void)?) { self.onRoll = onRoll }
        func userContentController(_ ucc: WKUserContentController, didReceive msg: WKScriptMessage) {
            if let v = msg.body as? Int { onRoll?(v) }
        }
    }
}`,
    };
  }

  function updateEmbedSnippet() {
    const { filename, code } = getSnippet(state.embedLang);
    embedFilename.textContent = filename;
    embedCodeBlock.textContent = code;
  }

  document.querySelectorAll('#embed-tabs .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#embed-tabs .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.embedLang = btn.dataset.lang;
      updateEmbedSnippet();
    });
  });

  copyCodeBtn.addEventListener('click', async () => {
    const text = embedCodeBlock.textContent;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    copyCodeBtn.textContent = 'Copied!';
    copyCodeBtn.classList.add('copied');
    setTimeout(() => {
      copyCodeBtn.textContent = 'Copy snippet';
      copyCodeBtn.classList.remove('copied');
    }, 1600);
  });

  // Initial sync
  syncStudio();
})();
