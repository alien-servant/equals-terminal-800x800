#!/usr/bin/env python3
"""Advance the = terminal shared count by one fixed step.

Step: 1,000,000/sec x 300 sec = 300,000,000 per run, matching the
Alien Data Centers step. Writes state.json atomically (tmp + rename).
The count is an exact integer; Python ints have no rounding here.
"""
import json
import os
from datetime import datetime, timezone

BASE = os.path.dirname(os.path.abspath(__file__))
STATE_PATH = os.path.join(BASE, "state.json")
STEP = 300000000


def main():
    with open(STATE_PATH, "r", encoding="utf-8") as f:
        state = json.load(f)
    state["count"] = int(state["count"]) + STEP
    state["run_count"] = int(state.get("run_count") or 0) + 1
    state["last_advance_utc"] = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    tmp = STATE_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)
        f.write("\n")
    os.replace(tmp, STATE_PATH)
    print("count=%d run_count=%d" % (state["count"], state["run_count"]))


if __name__ == "__main__":
    main()
