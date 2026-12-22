#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/apps/android"
BUILD_DIR="$ANDROID_DIR/build"
OUT_APK="$ROOT_DIR/dist/lumina-dice.apk"

SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
BUILD_TOOLS="${SDK_ROOT}/build-tools/35.0.0"
PLATFORM_JAR="${SDK_ROOT}/platforms/android-35/android.jar"

if [[ ! -f "$PLATFORM_JAR" ]]; then
  echo "Android SDK platform android-35 not found at $PLATFORM_JAR" >&2
  exit 1
fi

echo "==> Building web assets..."
node "$ROOT_DIR/scripts/build.mjs"

echo "==> Preparing Android assets..."
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/compiled" "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$BUILD_DIR/gen" "$ANDROID_DIR/assets/www" "$ROOT_DIR/dist"

# Copy offline-ready web app assets (strip Google Fonts tags for instant offline load)
cp "$ROOT_DIR/apps/web/styles.css" "$ANDROID_DIR/assets/www/"
cp "$ROOT_DIR/apps/web/app.js" "$ANDROID_DIR/assets/www/"
cp "$ROOT_DIR/apps/web/dice-3d.umd.js" "$ANDROID_DIR/assets/www/"
python3 - <<'PY' "$ROOT_DIR/apps/web/index.html" "$ANDROID_DIR/assets/www/index.html"
import re, sys
src, dst = sys.argv[1], sys.argv[2]
html = open(src, 'r', encoding='utf-8').read()
html = re.sub(r'<link[^>]*fonts\.[^>]*>\s*', '', html)
open(dst, 'w', encoding='utf-8').write(html)
PY

echo "==> Compiling Android resources with aapt2..."
"$BUILD_TOOLS/aapt2" compile --dir "$ANDROID_DIR/res" -o "$BUILD_DIR/compiled/resources.zip"

echo "==> Linking APK resources and generating R.java..."
"$BUILD_TOOLS/aapt2" link \
  -o "$BUILD_DIR/unaligned.apk" \
  -I "$PLATFORM_JAR" \
  --manifest "$ANDROID_DIR/AndroidManifest.xml" \
  --java "$BUILD_DIR/gen" \
  -A "$ANDROID_DIR/assets" \
  "$BUILD_DIR/compiled/resources.zip" \
  --auto-add-overlay

echo "==> Compiling Java sources..."
mapfile -t JAVA_FILES < <(find "$ANDROID_DIR/src" "$BUILD_DIR/gen" -name "*.java")
javac \
  --release 11 \
  -classpath "$PLATFORM_JAR" \
  -d "$BUILD_DIR/classes" \
  "${JAVA_FILES[@]}"

echo "==> Converting bytecode to DEX with d8..."
mapfile -t CLASS_FILES < <(find "$BUILD_DIR/classes" -name "*.class")
"$BUILD_TOOLS/d8" \
  --lib "$PLATFORM_JAR" \
  --min-api 24 \
  --output "$BUILD_DIR/dex" \
  "${CLASS_FILES[@]}"

echo "==> Adding classes.dex to APK..."
(
  cd "$BUILD_DIR/dex"
  zip -q -u "$BUILD_DIR/unaligned.apk" classes.dex
)

echo "==> Aligning APK..."
"$BUILD_TOOLS/zipalign" -f -p 4 "$BUILD_DIR/unaligned.apk" "$BUILD_DIR/aligned.apk"

KEYSTORE="$BUILD_DIR/debug.keystore"
echo "==> Signing APK with debug keystore..."
keytool -genkeypair \
  -v \
  -keystore "$KEYSTORE" \
  -storepass android \
  -alias lumina-debug \
  -keypass android \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -dname "CN=Lumina Dice,O=Lumina,C=US" >/dev/null 2>&1

"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:android \
  --key-pass pass:android \
  --out "$OUT_APK" \
  "$BUILD_DIR/aligned.apk"

echo "==> Verifying APK signature..."
"$BUILD_TOOLS/apksigner" verify --verbose "$OUT_APK" | head -n 10
ls -lh "$OUT_APK"
echo "APK_BUILD_COMPLETE: $OUT_APK"
