#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
arch="${1:-$(node -p process.arch)}"
case "$arch" in arm64|x64) ;; *) exit 2 ;; esac
mkdir -p out
tmp=$(mktemp -d)
# Download the exact runtime in package-lock, using Electron's checksum verification.
zip=$(node --input-type=module -e "import {downloadArtifact} from '@electron/get';import fs from 'node:fs';const version=JSON.parse(fs.readFileSync('node_modules/electron/package.json')).version; console.log(await downloadArtifact({version,platform:'darwin',arch:'$arch',artifactName:'electron'}))")
ditto -x -k "$zip" "$tmp"
app="$tmp/Mai.app"
mv "$tmp/Electron.app" "$app"
res="$app/Contents/Resources"
mkdir "$res/app"
cp -R src assets devices package.json "$res/app/"
rm -f "$res/default_app.asar"
plist="$app/Contents/Info.plist"
plutil -replace CFBundleIdentifier -string org.mai0501.pet "$plist"
plutil -replace CFBundleName -string Mai "$plist"
plutil -replace CFBundleDisplayName -string Mai "$plist"
plutil -replace NSLocalNetworkUsageDescription -string 'Connect to your paired Mai home computer.' "$plist"
codesign --force --deep --sign - "$app"
codesign --verify --deep "$app"
ditto -c -k --keepParent "$app" "out/Mai-mac-$arch.zip"
