#!/bin/sh
# Rebuilds everything: equations, shapes, slides. Pictures of the app and the data come from capture.cjs, measure.py and data_figures.py.
set -e
cd "$(dirname "$0")"
node equations.mjs && python equations.py && node render_shapes.cjs && node build_deck.js
[ -f build_report.js ] && node build_report.js || true
