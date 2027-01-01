#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "1/4 Installing Capacitor dependencies..."
npm install

echo "2/4 Preparing web assets in www/..."
node scripts/prepare-www.mjs

if [ ! -d "android" ]; then
  echo "3/4 Adding Android platform..."
  npx cap add android
else
  echo "3/4 Android platform already exists, syncing..."
fi

npx cap sync android

echo "4/4 Building debug APK..."
cd android
chmod +x ./gradlew
./gradlew assembleDebug

echo ""
echo "APK ready at:"
echo "  android/app/build/outputs/apk/debug/app-debug.apk"
