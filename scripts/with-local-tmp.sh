#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_PATH="$ROOT_DIR/.tmp"

mkdir -p "$TMP_PATH"

export TMPDIR="$TMP_PATH"
export TEMP="$TMP_PATH"
export TMP="$TMP_PATH"

exec "$@"
