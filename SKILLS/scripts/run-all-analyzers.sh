#!/bin/bash

# Exit on any command failure
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ARTIFACT_DIR="/Users/didi/.gemini/antigravity-ide/brain/7574a60c-9947-4a18-8c8f-ad712f1e4ebb"

echo "=== Starting Full Codebase Quality & Security Assessment ==="

# 1. Build frontend to get latest production build stats
echo ""
echo "Building frontend application..."
cd "$PROJECT_ROOT/frontend"
npm run build

# 2. Run bug (lint) check
echo ""
echo "Running code bug & style checks..."
cd "$PROJECT_ROOT"
node "$SCRIPT_DIR/check-bugs.js" || true

# 3. Run TS compiler type checks
echo ""
echo "Running type safety checks..."
node "$SCRIPT_DIR/check-types.js" || true

# 4. Run vulnerability & custom security check
echo ""
echo "Running security audits..."
node "$SCRIPT_DIR/check-security.js" || true

# 5. Run performance latency checks
echo ""
echo "Running performance benchmarks..."
node "$SCRIPT_DIR/check-performance.js" || true

# 6. Compile all JSON results into the final Markdown report
echo ""
echo "Compiling final markdown overview report..."
node "$SCRIPT_DIR/compile-reports.js"

# 7. Copy report to the artifact directory for easy user access
if [ -d "$ARTIFACT_DIR" ]; then
  cp "$PROJECT_ROOT/reports/code_quality_report.md" "$ARTIFACT_DIR/code_quality_report.md"
  echo "Copied report to user brain artifact directory."
fi

echo ""
echo "=== Assessment Complete! Report generated at reports/code_quality_report.md ==="
