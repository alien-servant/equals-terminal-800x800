#!/bin/sh
# Local runner for the = terminal counter.
# Runs advance_state.py every 300 seconds and restarts it if it stops.
# This is a plain loop script on purpose: do NOT install it as a
# systemd unit (units in this VM get wiped on restart). Run it with:
#   nohup sh ~/workspace/binary-pattern/equals-terminal-1000x900/advance_loop.sh >/tmp/equals-terminal-loop.log 2>&1 &
# Stop it with: pkill -f equals-terminal-1000x900/advance_loop.sh
DIR="$(dirname "$0")"
while true; do
  python3 "$DIR/advance_state.py" || echo "advance failed at $(date -u +%FT%TZ), retrying in 5s"
  sleep 300
done
