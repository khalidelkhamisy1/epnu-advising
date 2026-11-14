"""Tool lanes (TOOL-RULES 3-4): which lane a tool falls in, and whether the hook trigger fires on it at all.
Usage: python lane_check.py <lanes.json> <tool> [action]
       python lane_check.py --coverage <settings.json> <tool> ...
       python lane_check.py --selftest
Stdlib only. Exit 1 when a tool is not covered.
"""
import json, re, sys


def lane(lanes, tool, action=""):
    """-> 'closed' | 'approval' | None. Closed wins."""
    key = f"{tool}:{action or ''}"
    for name in ("closed", "approval"):
        if any(re.search(p, key) for p in lanes.get(name, [])):
            return name
    return None


def uncovered(settings, tools):
    """Tools no PreToolUse matcher fires on: a guard branch for one of these is dead code."""
    rules = settings.get("hooks", {}).get("PreToolUse", [])
    matchers = [r.get("matcher") or ".*" for r in rules]
    return [t for t in tools if not any(re.fullmatch(m, t) for m in matchers)]


def selftest():
    lanes = {"approval": ["^mcp__.*__send", "^Page:(publish|)$"], "closed": ["^mcp__.*__wipe"]}
    assert lane(lanes, "mcp__item_x__send_message") == "approval"
    assert lane(lanes, "mcp__item_x__wipe_all") == "closed"
    assert lane(lanes, "mcp__item_x__search") is None
    assert lane(lanes, "Page", "publish") == "approval" and lane(lanes, "Page") == "approval"
    assert lane(lanes, "Page", "read") is None
    s = {"hooks": {"PreToolUse": [{"matcher": "Bash|mcp__.*"}]}}
    assert uncovered(s, ["Bash", "mcp__a__b"]) == [] and uncovered(s, ["CronCreate"]) == ["CronCreate"]
    assert uncovered({"hooks": {"PreToolUse": [{"hooks": []}]}}, ["Any"]) == []    # no matcher = every tool
    print("lane_check selftest ok")
    return 0


def main(argv):
    if argv[:1] == ["--selftest"]:
        return selftest()
    if argv[:1] == ["--coverage"] and len(argv) > 2:
        miss = uncovered(json.load(open(argv[1], encoding="utf-8")), argv[2:])
        print("not covered: " + ", ".join(miss) if miss else "all covered")
        return 1 if miss else 0
    if len(argv) >= 2:
        print(lane(json.load(open(argv[0], encoding="utf-8")), *argv[1:3]) or "free")
        return 0
    print(__doc__)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
