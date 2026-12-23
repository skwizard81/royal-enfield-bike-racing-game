#!/bin/zsh
# Double-click to play. Close this window to quit the game.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:$PATH"
[ -d node_modules ] || npm install
npm start
