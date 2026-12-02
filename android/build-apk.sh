#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
MAIN_DIR="$ANDROID_DIR/app/src/main"
SDK_ROOT="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-/tmp/android-sdk}}"
BUILD_TOOLS="$SDK_ROOT/build-tools/34.0.0"
ANDROID_JAR="$SDK_ROOT/platforms/android-34/android.jar"
WORK_DIR="/tmp/thrifted-apk-build"
KEYSTORE="${ANDROID_KEYSTORE:-/tmp/thrifted-debug.keystore}"
KEYSTORE_PASS="${ANDROID_KEYSTORE_PASS:-android}"
KEY_PASS="${ANDROID_KEY_PASS:-android}"
KEY_ALIAS="${ANDROID_KEY_ALIAS:-thrifteddebug}"
OUT_APK="$ROOT_DIR/public/downloads/thrifted-ghana.apk"

if [ ! -f "$ANDROID_JAR" ] || [ ! -x "$BUILD_TOOLS/aapt2" ]; then
  echo "Missing Android SDK 34 or build-tools 34.0.0 at $SDK_ROOT" >&2
  exit 1
fi

export _JAVA_OPTIONS="${_JAVA_OPTIONS:--Xmx512m}"

echo "==> 1. Building web bundle (dist/)..."
(cd "$ROOT_DIR" && npm run build)

echo "==> 2. Syncing dist/ -> android/app/src/main/assets/www/ (excluding downloads/)..."
rm -rf "$MAIN_DIR/assets/www"
mkdir -p "$MAIN_DIR/assets/www"
tar --exclude='downloads' --exclude='sw.js' --exclude='workbox-*.js' -C "$ROOT_DIR/dist" -cf - . | tar -C "$MAIN_DIR/assets/www" -xf -

echo "==> 3. Preparing keystore..."
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass "$KEYSTORE_PASS" \
    -keypass "$KEY_PASS" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=THRIFTED Ghana, OU=Mobile, O=THRIFTED, L=Accra, C=GH" >/dev/null 2>&1
fi

echo "==> 4. Compiling Android resources (aapt2)..."
rm -rf "$WORK_DIR"
mkdir -p "$WORK_DIR/gen" "$WORK_DIR/classes" "$WORK_DIR/dex" "$ROOT_DIR/public/downloads"

"$BUILD_TOOLS/aapt2" compile --dir "$MAIN_DIR/res" -o "$WORK_DIR/res.zip"
"$BUILD_TOOLS/aapt2" link \
  -o "$WORK_DIR/unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$MAIN_DIR/AndroidManifest.xml" \
  --java "$WORK_DIR/gen" \
  -A "$MAIN_DIR/assets" \
  --min-sdk-version 24 \
  --target-sdk-version 34 \
  "$WORK_DIR/res.zip"

echo "==> 5. Compiling Java -> classes.dex..."
javac --release 8 -encoding UTF-8 -cp "$ANDROID_JAR" -d "$WORK_DIR/classes" \
  "$WORK_DIR/gen/com/thrifted/ghana/R.java" \
  "$MAIN_DIR/java/com/thrifted/ghana/MainActivity.java"

CLASS_FILES=()
while IFS= read -r -d '' f; do
  CLASS_FILES+=("$f")
done < <(find "$WORK_DIR/classes" -name '*.class' -print0)

"$BUILD_TOOLS/d8" --min-api 24 --lib "$ANDROID_JAR" --output "$WORK_DIR/dex" "${CLASS_FILES[@]}"

echo "==> 6. Packaging, zipaligning & signing APK..."
python3 - "$WORK_DIR/unsigned.apk" "$WORK_DIR/dex/classes.dex" <<'PY'
import sys, zipfile
apk_path, dex_path = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(apk_path, 'a', compression=zipfile.ZIP_DEFLATED) as zf:
    zf.write(dex_path, arcname='classes.dex')
PY
"$BUILD_TOOLS/zipalign" -p -f 4 "$WORK_DIR/unsigned.apk" "$WORK_DIR/aligned.apk"
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-pass "pass:$KEYSTORE_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --ks-key-alias "$KEY_ALIAS" \
  --out "$OUT_APK" \
  "$WORK_DIR/aligned.apk"

echo "==> 7. Verifying signed APK..."
"$BUILD_TOOLS/apksigner" verify --verbose "$OUT_APK"
"$BUILD_TOOLS/aapt2" dump badging "$OUT_APK" | grep -E '^(package|sdkVersion|targetSdkVersion|uses-permission|application-label)'
ls -lh "$OUT_APK"
