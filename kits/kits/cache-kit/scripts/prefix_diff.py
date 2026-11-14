#!/usr/bin/env python3
"""Where do two prompts stop sharing a prefix? Prefix and prompt caches reuse only an exact, byte-identical
prefix, so the first differing character is where every cache hit after it is lost.

Feed it two dumps of what was really sent (rendered prompt, request body, transcript slice), never the text you
logged before rendering: a default system prompt, a trailing newline or a re-serialized tool list differ only
after rendering.

Usage:  python prefix_diff.py <a.txt> <b.txt> [--context 60]
        python prefix_diff.py --selftest
Exit 0 = identical, 1 = they diverge (the report says where). Stdlib only.
"""
import sys


def first_diff(a, b):
    """Index of the first differing character, or None if identical."""
    n = min(len(a), len(b))
    i = next((k for k in range(n) if a[k] != b[k]), n)
    return None if i == n and len(a) == len(b) else i


def report(a, b, ctx=60):
    i = first_diff(a, b)
    if i is None:
        return f"identical: {len(a):,} chars, the whole prompt is cacheable"
    line = a.count("\n", 0, i) + 1
    col = i - (a.rfind("\n", 0, i) + 1) + 1
    show = lambda s: repr(s[max(0, i - ctx // 2):i + ctx // 2])
    return (f"shared prefix: {i:,} of {len(a):,} / {len(b):,} chars ({i / max(len(a), 1):.0%} of a)\n"
            f"first divergence: char {i:,}, line {line}, col {col}\n"
            f"  a: {show(a)}\n  b: {show(b)}\n"
            "Everything after this point is re-processed at full price on every call.")


def selftest():
    assert first_diff("abc", "abc") is None
    assert first_diff("abc", "abd") == 2
    assert first_diff("abc", "abcd") == 3            # one is a prefix of the other
    sys_a = "System: you are a careful editor.\nTools: [search, read]\nUser: q1"
    sys_b = "System: you are a careful editor.\nToday is Tuesday.\nTools: [search, read]\nUser: q1"
    r = report(sys_a, sys_b)
    assert "line 2, col 3" in r and "shared prefix: 36" in r, r   # "To" of Tools/Today still matches
    assert report("same", "same").startswith("identical")
    print(r)
    print("prefix_diff selftest ok")
    return 0


if __name__ == "__main__":
    args = sys.argv[1:]
    if args == ["--selftest"]:
        sys.exit(selftest())
    if len(args) not in (2, 4):
        sys.exit(__doc__)
    ctx = int(args[args.index("--context") + 1]) if "--context" in args else 60
    a, b = (open(p, encoding="utf-8", errors="replace").read() for p in args[:2])
    print(report(a, b, ctx))
    sys.exit(0 if first_diff(a, b) is None else 1)
