# Lumina Dice 3D

A high-quality, zero-dependency, **resolution-independent 3D WebGL dice engine**, interactive Studio web app, standalone offline Quick Draw tool, and signed Android demo APK.

Tap or click to spin, drag to orbit, flick to throw, configure sides (`D2`–`D100`), colors, and material finishes, and scale seamlessly from tiny inline icons to centerpiece tabletop displays without losing sharpness.

---

## Highlights

- **Crisp Beveled 3D Geometry** — Exact watertight chamfered polyhedra for `D2` (coin), `D4`, `D6` (pips or numerals), `D8`, `D10` (authentic kite-faced pentagonal trapezohedron), `D12`, `D20`, plus custom `D2`–`D100` dice (trapezohedra, beveled prisms, and multi-facet geodesic spheres).
- **6 Studio Material Finishes** — `Glossy`, `Matte`, `Metallic`, `Marble` (seamless 3D procedural veining in GLSL), `Pearl` (iridescent sheen), and `Crystal` (translucent refraction glow).
- **Zero-Blur Dynamic Scaling** — `ResizeObserver` tracks container size × `devicePixelRatio`, rebuilding mipmapped engraved RGBA mask atlases dynamically so shrinking or growing stays razor sharp.
- **Instant Live Colors** — Body color, ink/number color, and finish update via GLSL shader uniforms at 60 fps with zero texture redraw stutter.
- **Tactile Physics & Audio** — Quaternion spring-damped tumble, grounded dynamic contact shadow, landing ripple pulse, optional synthesized Web Audio clacks, and Android native haptic feedback.
- **Authoritative Rolls** — `dice.roll(targetValue)` lands physically on any specified face for multiplayer/server-authoritative games.
- **Zero Runtime Dependencies** — Works completely offline inside browsers, `file://`, and mobile WebViews (`dice-3d.umd.js` is ~88 KB uncompressed).

---

## Repository Layout

```text
dice-3d/
├── packages/dice-3d/          # Core zero-dependency WebGL library & <dice-3d> Web Component
│   ├── src/                   # math, geometry, textures, shaders, audio, Dice3D, web-component
│   └── dist/                  # Built dice-3d.js (ESM), dice-3d.umd.js (UMD), dice-3d.d.ts
├── apps/web/                  # Sample web app (Studio, Quick Draw tray, live Embed generator)
├── apps/android/              # Native Android project + reusable Dice3DView.java SDK component
├── dist/
│   ├── standalone-dice.html   # Single-file offline Quick Draw & Studio app (~137 KB)
│   └── lumina-dice.apk        # Signed, installable Android APK (API 24–35)
├── docs/EMBEDDING.md          # Complete developer embedding guide
└── scripts/
    ├── build.mjs              # Zero-dependency JS & standalone HTML bundler
    └── build-apk.sh           # Standalone Android SDK APK build & signing script
```

---

## Quick Start

### 1. Run the Sample Web App

```bash
# Serve apps/web locally (or open dist/standalone-dice.html directly)
npx serve apps/web
# or
python3 -m http.server 8080 --directory apps/web
```

### 2. Embed in HTML (3 lines)

```html
<script src="./packages/dice-3d/dist/dice-3d.umd.js"></script>
<dice-3d sides="20" color="#b83227" text-color="#f7f1e3" finish="glossy" size="260"></dice-3d>
```

See [**docs/EMBEDDING.md**](./docs/EMBEDDING.md) for ES Module, React/Next.js, Android (`Dice3DView`), iOS (`WKWebView`), Flutter/React Native, and multiplayer roll instructions.

### 3. Install the Android APK

Transfer [`dist/lumina-dice.apk`](./dist/lumina-dice.apk) to an Android 7.0+ (API 24+) device or run:

```bash
adb install dist/lumina-dice.apk
```

### 4. Rebuild From Source

```bash
# Rebuild library bundles + sample web asset + standalone HTML
node scripts/build.mjs

# Rebuild signed Android APK (uses Android SDK 35 + JDK 11+, no Gradle network needed)
./scripts/build-apk.sh
```

---

## License

MIT — use freely in personal and commercial web and mobile games.
