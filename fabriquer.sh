#!/bin/sh
# Assemble app.js à partir des morceaux de src/ (dans l'ordre des numéros)
cd "$(dirname "$0")" && { cat src/*.js; echo '}'; } > app.js && node --check app.js && echo "app.js assemblé"
