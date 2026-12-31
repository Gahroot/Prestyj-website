#!/bin/bash
# Runs one EZ Coder Goal inside the build container, with a hard time limit.
set -u
umask 022
mkdir -p "$HOME/.ezcoder"
# A placeholder: the real model key exists only in the gateway container.
cat > "$HOME/.ezcoder/auth.json" <<'JSON'
{"anthropic":{"accessToken":"placeholder-the-gateway-adds-the-real-key","refreshToken":"","expiresAt":4102444800000}}
JSON
# EZ Coder's shell passes on few environment settings, so these are found through files.
mkdir -p "$HOME/.cache" && ln -sfn /opt/browsers "$HOME/.cache/ms-playwright"
printf '%s' "$FW_GOAL_DIR" > "$HOME/.goal-dir"
printf '%s' "$AI_MODEL" > "$HOME/.ai-model"
cd /workspace
[ -d .git ] || git -c init.defaultBranch=main init -q .
git config user.name "First Win build" && git config user.email "build@localhost"
exec timeout --signal=TERM --kill-after=30 "$FW_TIME_LIMIT_SECONDS" \
  ezcoder goals run --headless "$FW_GOAL_DIR" >> "$FW_GOAL_DIR/run.log" 2>&1
