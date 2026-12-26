#!/bin/sh
# Builds signed APKs into dist/apk, or an unsigned release if this machine has no signing key.
set -eu
cd "$(dirname "$0")/.."
keys="$HOME/.config/have-been"
set --
if [ -f "$keys/signing.properties" ]; then
  set -- --secret "id=key,src=$keys/release.jks" --secret "id=signing,src=$keys/signing.properties"
fi
docker build -f android/Dockerfile "$@" --output dist/apk .
ls -l dist/apk
