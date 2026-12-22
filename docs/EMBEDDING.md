# Developer Embedding Guide — Lumina Dice 3D

Lumina Dice 3D is a **zero-dependency, resolution-independent WebGL 3D dice engine** designed to drop cleanly into:

- Plain HTML / static sites (`<dice-3d>` Web Component)
- Modern web apps (ES Module / TypeScript / React / Vue / Svelte / Next.js)
- Android apps & games (`Dice3DView.java` + hardware-accelerated WebGL + native haptics)
- iOS apps (`WKWebView` / SwiftUI)
- Standalone offline quick-draw sessions (`dist/standalone-dice.html`)

---

## 1. Drop-In Web Component (`<dice-3d>`)

Include the self-contained UMD bundle (`packages/dice-3d/dist/dice-3d.umd.js`, ~88 KB uncompressed, zero external requests) and place a `<dice-3d>` element anywhere on your page:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <script src="./dice-3d.umd.js"></script>
</head>
<body>
  <dice-3d
    id="game-die"
    sides="20"
    color="#b83227"
    text-color="#f7f1e3"
    finish="glossy"
    size="260"
    sound="true"
    shadow="true"
  ></dice-3d>

  <script>
    const die = document.getElementById('game-die');

    die.addEventListener('dice-roll-start', (e) => {
      console.log(`Rolling d${e.detail.sides}...`);
    });

    die.addEventListener('dice-roll-end', (e) => {
      console.log(`Landed on ${e.detail.value} (d${e.detail.sides})`);
    });

    // Optional: trigger roll from your own button or game turn logic
    // die.roll();      // Cryptographically random roll (returns Promise<number>)
    // die.roll(20);    // Deterministic server-authoritative roll landing on 20
  </script>
</body>
</html>
```

### Supported Attributes

| Attribute | Type | Default | Description |
| --- | --- | --- | --- |
| `sides` | integer (`2`–`100`) | `6` | Exact polyhedra for `2` (coin), `4`, `6`, `8`, `10`, `12`, `20`; beveled trapezohedra/prisms/multi-facet spheres for custom counts |
| `color` | hex string | `#b83227` | Die body color (updates live via shader uniform with zero redraw stutter) |
| `text-color` | hex string | `#f7f1e3` | Engraved numeral or pip ink color |
| `finish` | string | `glossy` | `glossy`, `matte`, `metallic`, `marble`, `pearl`, or `crystal` |
| `face-style` | string | `auto` | On `sides="6"`: `pips` (classic dots) or `numbers` |
| `size` | number or CSS length | `220` | Width & height (`260` -> `260px`, or `100%`, `20rem`, `40vmin`) |
| `sound` | boolean | `true` | Synthesized Web Audio roll clacks (no external audio files) |
| `shadow` | boolean | `true` | Dynamic soft contact shadow & landing ripple |
| `auto-rotate` | boolean | `false` | Gently rotates die when idle |
| `disabled` | boolean | `false` | Disables pointer click/drag interaction |
| `spin-duration` | integer (ms) | `1150` | Tumble duration in milliseconds |
| `value` | integer | `sides` | Initial or last rolled visible face value |

---

## 2. JavaScript / TypeScript ES Module

Import `Dice3D` directly from `packages/dice-3d/dist/dice-3d.js` (with full TypeScript declarations in `dice-3d.d.ts`):

```js
import { Dice3D } from './packages/dice-3d/dist/dice-3d.js';

const slot = document.getElementById('dice-slot');
const dice = new Dice3D(slot, {
  sides: 12,
  color: '#1e6b52',
  textColor: '#f2ead6',
  finish: 'marble',
  sound: true,
  shadow: true,
  onRollComplete: ({ value, sides }) => {
    gameState.applyRoll(value, sides);
  },
});

// Async roll returning rolled value
const rolled = await dice.roll();

// Live update without rebuilding WebGL context
dice.setOptions({ sides: 20, color: '#1f4e8c', finish: 'crystal' });

// Cleanup when unmounting view/scene
dice.destroy();
```

### Resizing Without Losing Visual Quality

Lumina Dice uses a built-in `ResizeObserver`:
1. The WebGL drawing buffer matches `containerSize × window.devicePixelRatio` (up to `3×`).
2. Engraved numeral/pip masks are stored in a crisp vector-rendered RGBA atlas with mipmaps and anisotropic filtering.
3. Crossing size thresholds automatically regenerates the atlas at higher resolution (`128` -> `256` -> `512` px per face).

Give the parent container **any** CSS size (`48px` badge, `160px` card widget, or `80vmin` centerpiece) and it stays razor-sharp!

---

## 3. React / Next.js Wrapper

```tsx
import { useEffect, useRef } from 'react';
import { Dice3D, type DiceFinish } from 'lumina-dice-3d';

interface DiceWidgetProps {
  sides?: number;
  color?: string;
  textColor?: string;
  finish?: DiceFinish;
  size?: number | string;
  onRoll?: (value: number) => void;
}

export function DiceWidget({
  sides = 6,
  color = '#b83227',
  textColor = '#f7f1e3',
  finish = 'glossy',
  size = 200,
  onRoll,
}: DiceWidgetProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const diceRef = useRef<Dice3D | null>(null);

  useEffect(() => {
    if (!mountRef.current) return;
    diceRef.current = new Dice3D(mountRef.current, {
      sides,
      color,
      textColor,
      finish,
      onRollComplete: ({ value }) => onRoll?.(value),
    });
    return () => {
      diceRef.current?.destroy();
      diceRef.current = null;
    };
  }, []);

  useEffect(() => {
    diceRef.current?.setOptions({ sides, color, textColor, finish });
  }, [sides, color, textColor, finish]);

  return <div ref={mountRef} style={{ width: size, height: size }} />;
}
```

> **Next.js App Router tip**: Mark the wrapper component with `'use client';` since WebGL runs in the browser.

---

## 4. Authoritative / Multiplayer Game Rolls

To prevent client-side tampering in multiplayer games:

1. Request the roll result from your backend server (or deterministic seeded PRNG).
2. Call `dice.roll(serverResult)`.
3. The die performs a realistic physical 3D tumble and lands **precisely** on `serverResult` facing the camera!

```js
const { result } = await fetch('/api/roll', { method: 'POST' }).then((r) => r.json());
await dice.roll(result); // Visual spin matches authoritative server result
```

---

## 5. Android Embedding (Native Java / Kotlin)

This repo ships a reusable drop-in view: [`Dice3DView.java`](../apps/android/src/com/luminadice/sdk/Dice3DView.java).

### Setup

1. Copy `apps/android/src/com/luminadice/sdk/Dice3DView.java` into your Android project's Java source tree.
2. Copy `packages/dice-3d/dist/dice-3d.umd.js` to `src/main/assets/www/dice-3d.umd.js`.
3. Add `<uses-permission android:name="android.permission.VIBRATE" />` (optional, for haptic feedback) and ensure `android:hardwareAccelerated="true"` is enabled in `AndroidManifest.xml`.

### Java Usage

```java
Dice3DView dice = new Dice3DView(this);
dice.configure(20, "#1f4e8c", "#eef4ff", "crystal");
dice.setHapticsEnabled(true);
dice.setOnRollResultListener((value, sides) -> {
    runOnUiThread(() -> updateScore(value));
});

int sizePx = (int) (220 * getResources().getDisplayMetrics().density);
container.addView(dice, new FrameLayout.LayoutParams(sizePx, sizePx, Gravity.CENTER));

// Trigger random or server-authoritative roll
dice.roll();
// dice.roll(18);
```

### Kotlin Usage

```kotlin
val dice = Dice3DView(this).apply {
    configure(sides = 6, bodyColorHex = "#1e6b52", textColorHex = "#f2ead6", finish = "marble")
    setOnRollResultListener { value, sides ->
        runOnUiThread { scoreText.text = "Rolled $value (d$sides)" }
    }
}
val sizePx = (180 * resources.displayMetrics.density).toInt()
container.addView(dice, FrameLayout.LayoutParams(sizePx, sizePx, Gravity.CENTER))
```

### Rebuilding the Sample APK

```bash
# Requires Android SDK 35 + JDK 11+ (no Gradle download required)
./scripts/build-apk.sh
# Output: dist/lumina-dice.apk
```

---

## 6. iOS Embedding (SwiftUI / WKWebView)

1. Drag `packages/dice-3d/dist/dice-3d.umd.js` into your Xcode target's resources.
2. Wrap it with `WKWebView` (see the **Embed -> iOS (Swift)** tab inside the sample web app for copy-ready SwiftUI code).
3. Listen to `window.webkit.messageHandlers.diceResult` for roll outcomes, and call `webView.evaluateJavaScript("document.getElementById('d').roll()")` to spin from Swift.

---

## 7. Cross-Platform Frameworks (Capacitor / React Native / Flutter)

- **Capacitor / Ionic**: Install or copy `dice-3d.js` directly into your web layer and use `<dice-3d>` natively.
- **React Native**: Load `dice-3d.umd.js` inside `react-native-webview` and relay `dice-roll-end` via `window.ReactNativeWebView.postMessage(...)`.
- **Flutter**: Load the offline asset via `webview_flutter` and attach a `JavaScriptChannel` to receive `{ value, sides }` results.

---

## 8. Standalone Quick Draw Mode

For instant tabletop play with zero installation or server:

- Open [`dist/standalone-dice.html`](../dist/standalone-dice.html) in any desktop or mobile browser.
- Everything (engine, studio UI, multi-dice Quick Draw tray, shaders, and audio synthesizer) is inlined into a single offline ~137 KB HTML file.
