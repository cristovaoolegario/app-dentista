#!/usr/bin/env bash
# Formatação, vet e testes com -race.
set -euo pipefail
cd "$(dirname "$0")/.."

unformatted=$(gofmt -l .)
if [ -n "$unformatted" ]; then echo "gofmt: $unformatted" >&2; exit 1; fi
go vet -tags e2e ./...
go test -race ./...
